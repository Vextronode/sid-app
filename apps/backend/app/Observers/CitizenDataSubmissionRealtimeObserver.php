<?php

namespace App\Observers;

use App\Events\CitizenDataSubmissionChanged;
use App\Models\CitizenDataSubmission;

/**
 * Sinyal realtime setiap kali pengajuan data penduduk masuk, diputuskan,
 * atau dihapus, supaya antrean pemeriksa di semua layar ikut berubah.
 */
class CitizenDataSubmissionRealtimeObserver
{
    public function created(CitizenDataSubmission $submission): void
    {
        $this->signal($submission);
    }

    public function updated(CitizenDataSubmission $submission): void
    {
        if (array_diff(array_keys($submission->getChanges()), ['updated_at']) === []) {
            return;
        }

        $this->signal($submission);
    }

    public function deleted(CitizenDataSubmission $submission): void
    {
        $this->signal($submission);
    }

    private function signal(CitizenDataSubmission $submission): void
    {
        CitizenDataSubmissionChanged::dispatch((string) $submission->getKey());
    }
}
