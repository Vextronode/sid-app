<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Sinyal realtime "pengajuan data penduduk berubah" (masuk, disetujui,
 * ditolak), dikirim CitizenDataSubmissionRealtimeObserver.
 *
 * Ke `citizen-data-submissions.staff` (Staf SIDUTama dan Kasi Pemerintahan,
 * pemeriksa pengajuan). Hanya id: penerima mengambil ulang daftarnya lewat
 * GET /api/citizen-data-submissions. Pengaju tidak punya akun, jadi tidak
 * ada channel pribadi; mereka mengecek status dengan kode dan No KK.
 *
 * ShouldRescue: Reverb yang tidak terjangkau tidak menggagalkan pengajuan
 * atau keputusan; galatnya hanya dilaporkan ke log.
 */
class CitizenDataSubmissionChanged implements ShouldBroadcast, ShouldDispatchAfterCommit, ShouldRescue
{
    use Dispatchable, InteractsWithSockets;

    public const CHANNEL = 'citizen-data-submissions.staff';

    public function __construct(
        public readonly string $submissionId,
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
        return 'citizen-data-submission.changed';
    }

    /**
     * @return array{type: string, id: string}
     */
    public function broadcastWith(): array
    {
        return ['type' => 'citizen-data-submission', 'id' => $this->submissionId];
    }
}
