<?php

namespace App\Observers;

use App\Events\AnnouncementChanged;
use App\Models\Announcement;

/**
 * Sinyal realtime setiap kali pengumuman beranda dibuat, diganti, atau
 * dihapus (oleh Staf maupun announcements:prune), supaya bar pengumuman
 * di halaman publik yang sedang terbuka ikut berubah.
 */
class AnnouncementRealtimeObserver
{
    public function created(Announcement $announcement): void
    {
        $this->signal($announcement);
    }

    public function updated(Announcement $announcement): void
    {
        if (array_diff(array_keys($announcement->getChanges()), ['updated_at']) === []) {
            return;
        }

        $this->signal($announcement);
    }

    public function deleted(Announcement $announcement): void
    {
        $this->signal($announcement);
    }

    private function signal(Announcement $announcement): void
    {
        AnnouncementChanged::dispatch((string) $announcement->getKey());
    }
}
