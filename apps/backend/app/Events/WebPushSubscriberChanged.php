<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Sinyal realtime "daftar Pelanggan Notifikasi berubah": perangkat mulai atau
 * berhenti berlangganan, langganan kedaluwarsa dihapus, atau status
 * perangkat berganti setelah push dikirim. Dikirim
 * PushSubscriptionRealtimeObserver dan RecordWebPushDelivery.
 *
 * Ke `web-push-subscribers.staff` (Staf SIDUTama, satu-satunya pembaca menu
 * itu). Hanya id akun pemilik perangkat: daftar diambil ulang lewat
 * GET /api/web-push-subscribers.
 *
 * ShouldRescue: Reverb yang tidak terjangkau tidak menggagalkan langganan
 * atau pengiriman push; galatnya hanya dilaporkan ke log.
 */
class WebPushSubscriberChanged implements ShouldBroadcast, ShouldDispatchAfterCommit, ShouldRescue
{
    use Dispatchable, InteractsWithSockets;

    public const CHANNEL = 'web-push-subscribers.staff';

    public function __construct(
        public readonly string $accountId,
    ) {}

    /**
     * @return list<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel(self::CHANNEL)];
    }

    public function broadcastAs(): string
    {
        return 'web-push-subscriber.changed';
    }

    /**
     * @return array{type: string, id: string}
     */
    public function broadcastWith(): array
    {
        return ['type' => 'web-push-subscriber', 'id' => $this->accountId];
    }
}
