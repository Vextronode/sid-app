<?php

namespace Tests\Feature\Realtime;

use App\Events\AnnouncementChanged;
use App\Models\Announcement;
use App\Models\User;
use App\Models\Village;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

/**
 * Setiap perubahan pengumuman beranda yang tersimpan mengirim
 * AnnouncementChanged ke channel publik `announcements`, supaya bar
 * pengumuman di halaman publik yang sedang terbuka ikut berubah.
 */
class AnnouncementChangedBroadcastTest extends TestCase
{
    use RefreshDatabase;

    private User $staf;

    protected function setUp(): void
    {
        parent::setUp();

        $village = Village::create(['name' => 'Desa Cibenda', 'code' => 'CBD']);
        $this->staf = User::factory()->create(['village_id' => $village->id, 'role' => 'staf_sid']);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return [
            'title' => 'Kantor desa tutup Jumat siang',
            'body' => 'Pelayanan surat dibuka lagi Senin pukul 08.00.',
            'duration_value' => 12,
            'duration_unit' => 'hour',
            ...$overrides,
        ];
    }

    public function test_publishing_an_announcement_sends_a_signal(): void
    {
        Event::fake([AnnouncementChanged::class]);

        $this->actingAs($this->staf)->putJson('/api/announcement', $this->payload())->assertOk();

        $announcement = Announcement::query()->sole();
        Event::assertDispatchedTimes(AnnouncementChanged::class, 1);
        Event::assertDispatched(
            AnnouncementChanged::class,
            fn (AnnouncementChanged $event) => $event->announcementId === (string) $announcement->id,
        );
    }

    public function test_replacing_an_announcement_sends_a_signal(): void
    {
        $this->actingAs($this->staf)->putJson('/api/announcement', $this->payload())->assertOk();
        Event::fake([AnnouncementChanged::class]);

        $this->actingAs($this->staf)
            ->putJson('/api/announcement', $this->payload(['title' => 'Posyandu Sabtu pagi']))
            ->assertOk();

        Event::assertDispatchedTimes(AnnouncementChanged::class, 1);
    }

    public function test_saving_identical_content_sends_no_signal(): void
    {
        $this->actingAs($this->staf)->putJson('/api/announcement', $this->payload())->assertOk();
        Event::fake([AnnouncementChanged::class]);

        // Tanpa durasi, waktu berakhir dipertahankan: tidak ada kolom berubah.
        $this->actingAs($this->staf)
            ->putJson('/api/announcement', $this->payload(['duration_value' => null, 'duration_unit' => null]))
            ->assertOk();

        Event::assertNotDispatched(AnnouncementChanged::class);
    }

    public function test_deleting_an_announcement_sends_a_signal(): void
    {
        $this->actingAs($this->staf)->putJson('/api/announcement', $this->payload())->assertOk();
        Event::fake([AnnouncementChanged::class]);

        $this->actingAs($this->staf)->deleteJson('/api/announcement')->assertSuccessful();

        Event::assertDispatchedTimes(AnnouncementChanged::class, 1);
    }

    public function test_pruning_an_expired_announcement_sends_a_signal(): void
    {
        $this->actingAs($this->staf)->putJson('/api/announcement', $this->payload())->assertOk();
        Event::fake([AnnouncementChanged::class]);

        $this->travel(13)->hours();
        $this->artisan('announcements:prune')->assertSuccessful();

        Event::assertDispatchedTimes(AnnouncementChanged::class, 1);
    }

    public function test_rejected_save_sends_no_signal(): void
    {
        Event::fake([AnnouncementChanged::class]);

        $this->actingAs($this->staf)
            ->putJson('/api/announcement', $this->payload(['duration_value' => null, 'duration_unit' => null]))
            ->assertStatus(422);

        Event::assertNotDispatched(AnnouncementChanged::class);
    }

    public function test_signal_goes_to_the_public_channel_after_commit(): void
    {
        $event = new AnnouncementChanged('42');

        $this->assertInstanceOf(ShouldBroadcast::class, $event);
        $this->assertInstanceOf(ShouldDispatchAfterCommit::class, $event);
        $this->assertSame('announcement.changed', $event->broadcastAs());
        $this->assertSame(['type' => 'announcement', 'id' => '42'], $event->broadcastWith());

        $channels = $event->broadcastOn();
        $this->assertCount(1, $channels);
        $this->assertInstanceOf(Channel::class, $channels[0]);
        $this->assertNotInstanceOf(PrivateChannel::class, $channels[0]);
        $this->assertSame('announcements', $channels[0]->name);
    }
}
