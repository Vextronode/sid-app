<?php

namespace Tests\Feature\Realtime;

use App\Events\AccountChanged;
use App\Models\Citizen;
use App\Models\Rt;
use App\Models\User;
use App\Models\Village;
use App\Repositories\UserRepository;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Perubahan akses akun (dinonaktifkan, berganti peran, wajib ganti kata
 * sandi) mengirim AccountChanged ke channel akun itu, supaya layarnya yang
 * sedang terbuka langsung memeriksa ulang sesi.
 */
class AccountChangedBroadcastTest extends TestCase
{
    use RefreshDatabase;

    private function assertSignalFor(User $user, int $times = 1): void
    {
        Event::assertDispatchedTimes(AccountChanged::class, $times);
        Event::assertDispatched(
            AccountChanged::class,
            fn (AccountChanged $event) => $event->userId === (string) $user->id,
        );
    }

    public function test_deactivating_an_account_sends_a_signal_to_its_owner(): void
    {
        $staf = User::factory()->create(['role' => 'staf_sid']);
        $target = User::factory()->create(['is_active' => true]);
        Event::fake([AccountChanged::class]);

        $this->actingAs($staf)->patchJson("/api/users/{$target->id}/toggle-status")->assertOk();

        $this->assertSignalFor($target);
    }

    public function test_resetting_a_password_sends_a_signal_to_its_owner(): void
    {
        $staf = User::factory()->create(['role' => 'staf_sid']);
        $target = User::factory()->create(['role' => 'warga', 'must_change_password' => false]);
        Event::fake([AccountChanged::class]);

        $this->actingAs($staf)->postJson("/api/users/{$target->id}/reset-password")->assertOk();

        $this->assertSignalFor($target);
    }

    public function test_promoting_a_citizen_sends_a_signal_for_the_new_role(): void
    {
        Storage::fake('public');
        $village = Village::factory()->create();
        $staf = User::factory()->create(['role' => 'staf_sid', 'village_id' => $village->id]);
        $citizen = Citizen::factory()->create(['village_id' => $village->id]);
        $target = User::factory()->create([
            'role' => 'warga',
            'village_id' => $village->id,
            'citizen_id' => $citizen->id,
        ]);
        $rt = Rt::factory()->create(['village_id' => $village->id]);
        Event::fake([AccountChanged::class]);

        $this->actingAs($staf)
            ->post('/api/officials/promote', [
                'user_id' => $target->id,
                'position' => 'rt',
                'rt_id' => $rt->id,
                'started_at' => today()->toDateString(),
                'term_ends_at' => today()->addYear()->toDateString(),
                'photo' => UploadedFile::fake()->image('foto.jpg'),
            ], ['Accept' => 'application/json'])
            ->assertCreated();

        $this->assertSignalFor($target);
    }

    public function test_role_update_through_the_repository_sends_a_signal(): void
    {
        $user = User::factory()->create(['role' => 'rt']);
        Event::fake([AccountChanged::class]);

        app(UserRepository::class)->updateRole($user->id, 'warga');

        $this->assertSignalFor($user);
    }

    public function test_changes_that_do_not_affect_access_send_no_signal(): void
    {
        $user = User::factory()->create();
        Event::fake([AccountChanged::class]);

        $user->update(['name' => 'Nama Baru', 'email' => 'baru@example.test']);

        Event::assertNotDispatched(AccountChanged::class);
    }

    public function test_deleting_an_account_sends_a_signal(): void
    {
        $user = User::factory()->create();
        Event::fake([AccountChanged::class]);

        $user->delete();

        $this->assertSignalFor($user);
    }

    public function test_signal_goes_only_to_the_owner_channel_after_commit(): void
    {
        $event = new AccountChanged('user-7');

        $this->assertInstanceOf(ShouldBroadcast::class, $event);
        $this->assertInstanceOf(ShouldDispatchAfterCommit::class, $event);
        $this->assertSame('account.changed', $event->broadcastAs());
        $this->assertSame(['type' => 'account', 'id' => 'user-7'], $event->broadcastWith());

        $channels = $event->broadcastOn();
        $this->assertCount(1, $channels);
        $this->assertInstanceOf(PrivateChannel::class, $channels[0]);
        $this->assertSame('private-App.Models.User.user-7', $channels[0]->name);
    }
}
