<?php

namespace Tests\Feature\Realtime;

use App\Enums\UserRole;
use App\Events\AccountRequestChanged;
use App\Events\CitizenDataSubmissionChanged;
use App\Models\User;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\UsesReverbBroadcaster;
use Tests\TestCase;

/**
 * Sinyal realtime antrean pengajuan data penduduk, aktivasi akun, dan ganti
 * foto profil: bentuk event dan otorisasi channel petugasnya. Pengiriman
 * dari tiap aksi diuji di test fiturnya masing-masing.
 */
class AccountAndSubmissionRequestBroadcastTest extends TestCase
{
    use RefreshDatabase;
    use UsesReverbBroadcaster;

    public function test_submission_signal_goes_to_reviewers_only_and_carries_only_the_id(): void
    {
        $event = new CitizenDataSubmissionChanged('42');

        $this->assertInstanceOf(ShouldBroadcast::class, $event);
        $this->assertInstanceOf(ShouldDispatchAfterCommit::class, $event);
        $this->assertInstanceOf(ShouldRescue::class, $event);
        $this->assertSame(['private-citizen-data-submissions.staff'], $this->channelNames($event->broadcastOn()));
        $this->assertSame('citizen-data-submission.changed', $event->broadcastAs());
        $this->assertSame(['type' => 'citizen-data-submission', 'id' => '42'], $event->broadcastWith());
    }

    public function test_account_request_signal_goes_to_area_officials_and_the_owner(): void
    {
        $event = new AccountRequestChanged(AccountRequestChanged::PROFILE_PHOTO_REQUEST, '7', 'user-uuid');

        $this->assertInstanceOf(ShouldDispatchAfterCommit::class, $event);
        $this->assertInstanceOf(ShouldRescue::class, $event);
        $this->assertSame(
            ['private-area-requests.staff', 'private-App.Models.User.user-uuid'],
            $this->channelNames($event->broadcastOn()),
        );
        $this->assertSame('profile-photo-request.changed', $event->broadcastAs());
        $this->assertSame(['type' => 'profile-photo-request', 'id' => '7'], $event->broadcastWith());

        $withoutOwner = new AccountRequestChanged(AccountRequestChanged::ACCOUNT_REGISTRATION, '8');

        $this->assertSame(['private-area-requests.staff'], $this->channelNames($withoutOwner->broadcastOn()));
        $this->assertSame('account-registration.changed', $withoutOwner->broadcastAs());
    }

    public function test_unknown_account_request_type_is_refused(): void
    {
        $this->expectException(InvalidArgumentException::class);

        new AccountRequestChanged('letter', '1');
    }

    /**
     * @return array<string, array{string, bool, bool}>
     */
    public static function channelAccess(): array
    {
        $cases = [];

        foreach (UserRole::values() as $role) {
            $cases[$role] = [
                $role,
                in_array($role, [UserRole::StafSid->value, UserRole::KasiPemerintahan->value], true),
                in_array($role, [UserRole::Rt->value, UserRole::Rw->value, UserRole::Kadus->value, UserRole::StafSid->value], true),
            ];
        }

        return $cases;
    }

    #[DataProvider('channelAccess')]
    public function test_each_role_authorizes_only_the_request_channels_it_reviews(string $role, bool $submissions, bool $areaRequests): void
    {
        $this->useReverbBroadcaster();
        $user = User::factory()->role($role)->create();

        $this->actingAs($user)
            ->authorizeChannel('private-citizen-data-submissions.staff')
            ->assertStatus($submissions ? 200 : 403);
        $this->actingAs($user)
            ->authorizeChannel('private-area-requests.staff')
            ->assertStatus($areaRequests ? 200 : 403);
    }

    /**
     * @param  list<PrivateChannel>  $channels
     * @return list<string>
     */
    private function channelNames(array $channels): array
    {
        return array_map(fn (PrivateChannel $channel) => $channel->name, $channels);
    }
}
