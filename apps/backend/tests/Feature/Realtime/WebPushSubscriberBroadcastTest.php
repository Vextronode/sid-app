<?php

namespace Tests\Feature\Realtime;

use App\Enums\UserRole;
use App\Events\WebPushSubscriberChanged;
use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Minishlink\WebPush\MessageSentReport;
use NotificationChannels\WebPush\Events\NotificationFailed;
use NotificationChannels\WebPush\Events\NotificationSent;
use NotificationChannels\WebPush\WebPushMessage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\UsesReverbBroadcaster;
use Tests\TestCase;

/**
 * Sinyal realtime menu Pelanggan Notifikasi: bentuk event, otorisasi
 * channel Staf SIDUTama, dan kapan sinyal dikirim (berlangganan, berhenti,
 * kedaluwarsa, status perangkat berganti setelah push).
 */
class WebPushSubscriberBroadcastTest extends TestCase
{
    use RefreshDatabase;
    use UsesReverbBroadcaster;

    private const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/device-1';

    public function test_signal_goes_to_staf_sid_only_and_carries_only_the_account_id(): void
    {
        $event = new WebPushSubscriberChanged('user-uuid');

        $this->assertInstanceOf(ShouldBroadcast::class, $event);
        $this->assertInstanceOf(ShouldDispatchAfterCommit::class, $event);
        $this->assertInstanceOf(ShouldRescue::class, $event);
        $this->assertSame(
            ['private-web-push-subscribers.staff'],
            array_map(fn (PrivateChannel $channel) => $channel->name, $event->broadcastOn()),
        );
        $this->assertSame('web-push-subscriber.changed', $event->broadcastAs());
        $this->assertSame(['type' => 'web-push-subscriber', 'id' => 'user-uuid'], $event->broadcastWith());
    }

    /**
     * @return array<string, array{string}>
     */
    public static function roles(): array
    {
        return array_combine(UserRole::values(), array_map(fn (string $role) => [$role], UserRole::values()));
    }

    #[DataProvider('roles')]
    public function test_only_staf_sid_authorizes_the_channel(string $role): void
    {
        $this->useReverbBroadcaster();

        $this->actingAs(User::factory()->role($role)->create())
            ->authorizeChannel('private-web-push-subscribers.staff')
            ->assertStatus($role === UserRole::StafSid->value ? 200 : 403);
    }

    public function test_subscribing_and_unsubscribing_send_a_signal_for_the_account(): void
    {
        Event::fake([WebPushSubscriberChanged::class]);
        $user = User::factory()->create();

        $this->actingAs($user)
            ->postJson('/api/push-subscriptions', [
                'endpoint' => self::ENDPOINT,
                'keys' => ['p256dh' => 'p', 'auth' => 'a'],
            ])
            ->assertCreated();

        Event::assertDispatched(
            WebPushSubscriberChanged::class,
            fn (WebPushSubscriberChanged $event) => $event->accountId === (string) $user->id,
        );
        $afterSubscribe = count(Event::dispatched(WebPushSubscriberChanged::class));

        $this->actingAs($user)
            ->deleteJson('/api/push-subscriptions', ['endpoint' => self::ENDPOINT])
            ->assertSuccessful();

        $this->assertDatabaseMissing('push_subscriptions', ['endpoint' => self::ENDPOINT]);
        $this->assertCount($afterSubscribe + 1, Event::dispatched(WebPushSubscriberChanged::class));
    }

    public function test_an_expired_subscription_removed_while_sending_sends_a_signal(): void
    {
        $subscription = $this->subscription();
        Event::fake([WebPushSubscriberChanged::class]);

        // ReportHandler package menghapus langganan kedaluwarsa per model.
        $subscription->delete();
        event(new NotificationFailed($this->createMock(MessageSentReport::class), $subscription, new WebPushMessage));

        Event::assertDispatchedTimes(WebPushSubscriberChanged::class, 1);
    }

    public function test_delivery_results_signal_only_when_the_device_status_changes(): void
    {
        $subscription = $this->subscription();
        Event::fake([WebPushSubscriberChanged::class]);
        $report = $this->createMock(MessageSentReport::class);

        // belum_teruji -> aktif
        event(new NotificationSent($report, $subscription, new WebPushMessage));
        Event::assertDispatchedTimes(WebPushSubscriberChanged::class, 1);

        // aktif -> aktif: push rutin tidak mengirim sinyal.
        event(new NotificationSent($report, $subscription->fresh(), new WebPushMessage));
        Event::assertDispatchedTimes(WebPushSubscriberChanged::class, 1);

        // aktif -> perlu_dicek
        $this->travel(1)->minutes();
        event(new NotificationFailed($report, $subscription->fresh(), new WebPushMessage));
        Event::assertDispatchedTimes(WebPushSubscriberChanged::class, 2);
        $this->assertSame(PushSubscription::STATUS_NEEDS_CHECK, $subscription->fresh()->status());
    }

    public function test_recording_a_delivery_does_not_touch_the_subscription_model_events(): void
    {
        $subscription = $this->subscription(['last_success_at' => now()->subDay()]);
        Event::fake([WebPushSubscriberChanged::class]);

        event(new NotificationSent($this->createMock(MessageSentReport::class), $subscription, new WebPushMessage));

        // Sudah aktif: tidak ada sinyal, termasuk dari observer (query dasar).
        Event::assertNotDispatched(WebPushSubscriberChanged::class);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function subscription(array $attributes = []): PushSubscription
    {
        $user = User::factory()->create();
        $subscription = $user->updatePushSubscription(self::ENDPOINT, 'public-key', 'auth-token');
        $subscription->forceFill($attributes)->save();

        /** @var PushSubscription */
        return $subscription->fresh();
    }
}
