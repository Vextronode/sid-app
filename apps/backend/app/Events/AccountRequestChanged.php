<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;
use InvalidArgumentException;

/**
 * Sinyal realtime permintaan akun warga yang diputuskan petugas wilayah
 * (D1/K4): aktivasi akun dan ganti foto profil. Dikirim
 * AccountRequestRealtimeObserver saat permintaan masuk, diajukan ulang,
 * disetujui, atau ditolak.
 *
 * Ke `area-requests.staff` (RT, RW, Kepala Dusun, Staf SIDUTama) dan ke
 * channel akun warga pemilik permintaan. Hanya id: tiap penerima mengambil
 * ulang daftarnya lewat REST, yang tetap disaring AreaApprovalRouter sesuai
 * jenjang dan wilayahnya, jadi petugas wilayah lain tidak melihat apa pun.
 *
 * ShouldRescue: Reverb yang tidak terjangkau tidak menggagalkan aksi;
 * galatnya hanya dilaporkan ke log.
 */
class AccountRequestChanged implements ShouldBroadcast, ShouldDispatchAfterCommit, ShouldRescue
{
    use Dispatchable, InteractsWithSockets;

    public const CHANNEL = 'area-requests.staff';

    public const ACCOUNT_REGISTRATION = 'account-registration';

    public const PROFILE_PHOTO_REQUEST = 'profile-photo-request';

    public function __construct(
        public readonly string $type,
        public readonly string $requestId,
        public readonly ?string $ownerId = null,
    ) {
        if (! in_array($type, [self::ACCOUNT_REGISTRATION, self::PROFILE_PHOTO_REQUEST], true)) {
            throw new InvalidArgumentException("Jenis permintaan akun tidak dikenal: {$type}");
        }
    }

    /**
     * @return list<PrivateChannel>
     */
    public function broadcastOn(): array
    {
        $channels = [new PrivateChannel(self::CHANNEL)];

        if ($this->ownerId !== null) {
            $channels[] = new PrivateChannel('App.Models.User.'.$this->ownerId);
        }

        return $channels;
    }

    public function broadcastAs(): string
    {
        return $this->type.'.changed';
    }

    /**
     * @return array{type: string, id: string}
     */
    public function broadcastWith(): array
    {
        return ['type' => $this->type, 'id' => $this->requestId];
    }
}
