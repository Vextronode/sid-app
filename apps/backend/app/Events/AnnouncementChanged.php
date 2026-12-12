<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Sinyal realtime "pengumuman beranda berubah": disimpan, diganti, dihapus
 * Staf SIDUTama, atau dihapus announcements:prune setelah lewat waktunya.
 *
 * Channel publik (`announcements`) karena bar pengumuman tampil untuk
 * pengunjung tanpa login; menu Pengumuman milik Staf memakai sinyal yang
 * sama. Isinya hanya jenis + id; pengumuman diambil ulang lewat
 * GET /api/public/home atau GET /api/announcement.
 *
 * ShouldRescue: Reverb yang tidak terjangkau tidak menggagalkan penyimpanan
 * pengumuman; galatnya hanya dilaporkan ke log.
 */
class AnnouncementChanged implements ShouldBroadcast, ShouldDispatchAfterCommit, ShouldRescue
{
    use Dispatchable, InteractsWithSockets;

    public const CHANNEL = 'announcements';

    public function __construct(public readonly string $announcementId) {}

    /**
     * @return list<Channel>
     */
    public function broadcastOn(): array
    {
        return [new Channel(self::CHANNEL)];
    }

    public function broadcastAs(): string
    {
        return 'announcement.changed';
    }

    /**
     * @return array{type: string, id: string}
     */
    public function broadcastWith(): array
    {
        return ['type' => 'announcement', 'id' => $this->announcementId];
    }
}
