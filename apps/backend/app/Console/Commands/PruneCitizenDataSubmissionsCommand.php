<?php

namespace App\Console\Commands;

use App\Services\CitizenDataSubmissionService;
use Illuminate\Console\Command;

/**
 * Menghapus pengajuan data penduduk yang sudah diputuskan lebih lama dari
 * masa simpan (config sid.citizen_data_submissions.decided_retention_days),
 * supaya data pribadi pengaju tidak tersimpan selamanya. Dijadwalkan harian
 * (routes/console.php).
 */
class PruneCitizenDataSubmissionsCommand extends Command
{
    protected $signature = 'citizen-data-submissions:prune';

    protected $description = 'Hapus pengajuan data penduduk yang sudah diputuskan dan lewat masa simpan';

    public function handle(CitizenDataSubmissionService $service): int
    {
        $deleted = $service->pruneDecided();

        if ($deleted > 0) {
            $this->info("Pengajuan data penduduk lama dihapus: {$deleted}.");
        }

        return self::SUCCESS;
    }
}
