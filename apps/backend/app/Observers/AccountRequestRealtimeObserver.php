<?php

namespace App\Observers;

use App\Events\AccountRequestChanged;
use App\Models\AccountRegistration;
use App\Models\ProfilePhotoRequest;

/**
 * Sinyal realtime untuk permintaan aktivasi akun dan ganti foto profil:
 * masuk, diajukan ulang, diputuskan, atau dihapus. Diterima petugas
 * wilayah dan warga pemilik permintaan.
 */
class AccountRequestRealtimeObserver
{
    public function created(AccountRegistration|ProfilePhotoRequest $request): void
    {
        $this->signal($request);
    }

    public function updated(AccountRegistration|ProfilePhotoRequest $request): void
    {
        if (array_diff(array_keys($request->getChanges()), ['updated_at']) === []) {
            return;
        }

        $this->signal($request);
    }

    public function deleted(AccountRegistration|ProfilePhotoRequest $request): void
    {
        $this->signal($request);
    }

    private function signal(AccountRegistration|ProfilePhotoRequest $request): void
    {
        AccountRequestChanged::dispatch(
            $request instanceof AccountRegistration
                ? AccountRequestChanged::ACCOUNT_REGISTRATION
                : AccountRequestChanged::PROFILE_PHOTO_REQUEST,
            (string) $request->getKey(),
            $request->user_id !== null ? (string) $request->user_id : null,
        );
    }
}
