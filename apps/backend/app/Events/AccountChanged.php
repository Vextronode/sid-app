<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Sinyal realtime "akses akun berubah": akun dinonaktifkan atau diaktifkan
 * lagi, perannya berganti (ditetapkan, diakhiri, atau dirotasi sebagai
 * pejabat), wajib mengganti kata sandi, atau dihapus. Dikirim
 * UserRealtimeObserver.
 *
 * Hanya ke channel akun itu sendiri. Isinya hanya jenis + id; layar
 * pemilik akun memeriksa ulang sesinya lewat GET /api/user, yang menolak
 * akun nonaktif (403) sehingga pengguna langsung keluar, atau memuat peran
 * baru beserta menunya.
 *
 * ShouldRescue: Reverb yang tidak terjangkau tidak menggagalkan aksi atas
 * akun; galatnya hanya dilaporkan ke log.
 */
class AccountChanged implements ShouldBroadcast, ShouldDispatchAfterCommit, ShouldRescue
{
    use Dispatchable, InteractsWithSockets;

    public function __construct(public readonly string $userId) {}

    /**
     * @return list<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('App.Models.User.'.$this->userId)];
    }

    public function broadcastAs(): string
    {
        return 'account.changed';
    }

    /**
     * @return array{type: string, id: string}
     */
    public function broadcastWith(): array
    {
        return ['type' => 'account', 'id' => $this->userId];
    }
}
