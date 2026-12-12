<?php

namespace App\Observers;

use App\Events\AccountChanged;
use App\Models\User;

/**
 * Sinyal realtime ke pemilik akun setiap kali aksesnya berubah, supaya
 * layar yang sedang terbuka langsung keluar (akun dinonaktifkan) atau
 * memakai peran dan menu barunya, tanpa menunggu request berikutnya.
 */
class UserRealtimeObserver
{
    // Kolom yang menentukan boleh tidaknya akun memakai aplikasi dan apa
    // yang boleh dilihatnya. Perubahan lain (nama, foto, kata sandi) tidak
    // mengubah akses, jadi tidak dikirim.
    private const ACCESS_COLUMNS = ['is_active', 'role', 'must_change_password'];

    public function updated(User $user): void
    {
        if (! $user->wasChanged(self::ACCESS_COLUMNS)) {
            return;
        }

        $this->signal($user);
    }

    public function deleted(User $user): void
    {
        $this->signal($user);
    }

    private function signal(User $user): void
    {
        AccountChanged::dispatch((string) $user->getKey());
    }
}
