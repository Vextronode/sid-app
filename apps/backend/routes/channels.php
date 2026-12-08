<?php

use App\Enums\UserRole;
use App\Events\AccountRequestChanged;
use App\Events\CitizenDataSubmissionChanged;
use App\Events\WebPushSubscriberChanged;
use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

/*
|--------------------------------------------------------------------------
| Channel broadcast (Laravel Reverb)
|--------------------------------------------------------------------------
| Otorisasi channel private lewat POST /api/broadcasting/auth (sesi Sanctum
| SPA, middleware di bootstrap/app.php). Event hanya membawa sinyal
| { type, id }; data tetap diambil lewat endpoint REST beserta aturan
| aksesnya, jadi channel tidak pernah memuat data warga.
*/

// Sinyal milik satu akun: notifikasi baru, perubahan surat yang
// diajukannya, dan permintaan aktivasi akun atau ganti fotonya. Pembanding
// string, tanpa query: id dari nama channel tidak pernah dipakai mencari data.
Broadcast::channel('App.Models.User.{id}', function (User $user, string $id): bool {
    return (string) $user->getKey() === $id;
});

// Perubahan surat untuk semua akun non-warga (RT, RW, Kadus, Kasi/Kaur,
// Kades/Sekdes, Staf). Hanya id surat; daftar yang diambil ulang tetap
// disaring LetterService::scopedQuery sesuai peran dan wilayah.
Broadcast::channel('letters.staff', function (User $user): bool {
    return $user->role !== UserRole::Warga->value;
});

// Antrean pengajuan data penduduk: pemeriksanya (Staf SIDUTama, Kasi
// Pemerintahan), sama dengan route citizen-data-submissions.
Broadcast::channel(CitizenDataSubmissionChanged::CHANNEL, function (User $user): bool {
    return in_array($user->role, [UserRole::StafSid->value, UserRole::KasiPemerintahan->value], true);
});

// Aktivasi akun dan ganti foto profil warga: petugas wilayah (RT, RW, Kepala
// Dusun) dan Staf SIDUTama, sama dengan route-nya. Hanya id; daftar yang
// diambil ulang tetap disaring AreaApprovalRouter sesuai jenjang dan wilayah.
Broadcast::channel(AccountRequestChanged::CHANNEL, function (User $user): bool {
    return in_array($user->role, [UserRole::Rt->value, UserRole::Rw->value, UserRole::Kadus->value, UserRole::StafSid->value], true);
});

// Menu Pelanggan Notifikasi: hanya Staf SIDUTama, sama dengan route
// web-push-subscribers. Hanya id akun pemilik perangkat.
Broadcast::channel(WebPushSubscriberChanged::CHANNEL, function (User $user): bool {
    return $user->role === UserRole::StafSid->value;
});

// `disaster-alerts` adalah channel publik (tanpa otorisasi): bar peringatan
// tampil untuk pengunjung tanpa login. Lihat DisasterAlertsChanged.
