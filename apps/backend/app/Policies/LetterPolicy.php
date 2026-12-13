<?php

namespace App\Policies;

use App\Enums\LetterDataAction;
use App\Enums\LetterResultStage;
use App\Enums\LetterStatus;
use App\Models\Letter;
use App\Models\LetterAttachment;
use App\Models\Official;
use App\Models\User;

class LetterPolicy
{
    public function __construct()
    {
        //
    }

    /**
     * Posisi yang scope aksesnya berbasis village_id (bukan wilayah RT/RW
     * spesifik) — sama seperti pola LetterService::scopeForKadesSekdes()
     * dan scopeForKasiKaur().
     */
    private const VILLAGE_SCOPED_ROLES = [
        'kepala_desa',
        'sekretaris_desa',
        'kasi_pemerintahan',
        'kaur_tu_umum',
    ];

    public function viewAny(User $user): bool
    {
        return true;
    }

    /**
     * Pemohon selalu dapat melihat suratnya. RW/Kadus/Kades/Sekdes hanya
     * melihat surat yang sudah melewati tahap RT dalam wilayahnya.
     * Kasi/Kaur hanya melihat surat final-approved sesuai penugasan.
     */
    public function view(User $user, Letter $letter): bool
    {
        if ($letter->submitted_by === $user->id) {
            return true;
        }

        return match ($user->role) {
            'warga' => false,
            'rt' => $this->isSameRt($user, $letter),
            'rw' => $this->isSameRw($user, $letter) && $this->wasApprovedByRt($letter),
            'kadus' => $this->isSameHamlet($user, $letter) && $this->wasApprovedByRt($letter),
            'staf_sid' => $this->isSameVillage($user, $letter),
            'kasi_pemerintahan', 'kaur_tu_umum' => $letter->status->value === 'approved'
                && $this->isSameVillage($user, $letter)
                && ($letter->letterType?->assigned_role === null
                    || $letter->letterType->assigned_role === $user->role),
            default => in_array($user->role, self::VILLAGE_SCOPED_ROLES, true)
                && $this->isSameVillage($user, $letter)
                && (
                    $this->wasApprovedByRt($letter)
                    || ($letter->currentFlowStep() !== null && $letter->currentFlowStep()->approver_position !== 'rt')
                ),
        };
    }

    /**
     * Lampiran surat: siapa pun yang boleh melihat suratnya. Dokumen isian
     * pendataan CPMI (F11) adalah bagian dari Data CPMI, jadi juga boleh
     * dibuka pembaca Data CPMI tersebut (MigrantWorkerPolicy), walau jenis
     * layanannya ditangani petugas lain.
     */
    public function viewAttachment(User $user, Letter $letter, LetterAttachment $attachment): bool
    {
        if ($this->view($user, $letter)) {
            return true;
        }

        $worker = $attachment->kind === LetterAttachment::KIND_FIELD ? $letter->migrantWorker : null;

        return $worker !== null && $user->can('view', $worker);
    }

    public function create(User $user): bool
    {
        return $user->is_active && $user->citizen_id !== null;
    }

    public function download(User $user, Letter $letter): bool
    {
        if ($letter->status->value !== 'approved') {
            return false;
        }

        if ($letter->submitted_by === $user->id) {
            return true;
        }

        if ($user->role === 'staf_sid') {
            return $this->isSameVillage($user, $letter);
        }

        if (in_array($user->role, ['kepala_desa', 'sekretaris_desa'], true)) {
            return $this->isSameVillage($user, $letter);
        }

        if (in_array($user->role, ['kasi_pemerintahan', 'kaur_tu_umum'], true)) {
            return $this->isSameVillage($user, $letter)
                && ($letter->letterType?->assigned_role === null
                    || $letter->letterType->assigned_role === $user->role);
        }

        return false;
    }

    /**
     * Terapkan perubahan data: hanya Kasi/Kaur yang ditugaskan pada tipe
     * surat (Staf SIDUTama mengubah data lewat Data Penduduk). Surat milik
     * sendiri boleh diterapkan sendiri sebagai hak jabatan; tercatat di log.
     * Hanya untuk surat final approved yang tipe suratnya punya aksi data.
     */
    public function fulfill(User $user, Letter $letter): bool
    {
        if (
            $letter->status->value !== 'approved'
            || ! $this->isSameVillage($user, $letter)
            || ($letter->letterType?->data_action ?? LetterDataAction::None) === LetterDataAction::None
        ) {
            return false;
        }

        return $this->isAssignedHandler($user, $letter);
    }

    /**
     * Pemohon mengunggah hasil dari instansi luar pada suratnya sendiri,
     * selama belum ada unggahan yang menunggu verifikasi atau diterima.
     */
    public function uploadResult(User $user, Letter $letter): bool
    {
        return $letter->submitted_by === $user->id
            && $letter->resultStage() === LetterResultStage::AwaitingUpload;
    }

    /**
     * Verifikasi hasil unggahan: hanya Kasi/Kaur yang ditugaskan pada jenis
     * surat (seperti Terapkan), termasuk hasil suratnya sendiri.
     */
    public function reviewResult(User $user, Letter $letter): bool
    {
        if (
            $letter->resultStage() !== LetterResultStage::UnderReview
            || ! $this->isSameVillage($user, $letter)
        ) {
            return false;
        }

        return $this->isAssignedHandler($user, $letter);
    }

    private function isAssignedHandler(User $user, Letter $letter): bool
    {
        return in_array($user->role, ['kasi_pemerintahan', 'kaur_tu_umum'], true)
            && ($letter->letterType?->assigned_role === null
                || $letter->letterType->assigned_role === $user->role);
    }

    /**
     * Hanya pemohon, dan hanya selama surat masih menunggu tanpa keputusan
     * apa pun (menunggu saksi atau menunggu RT). Surat yang sudah diproses,
     * terbit, atau ditolak tetap tersimpan beserta nomor dan riwayatnya;
     * staf tidak menghapus surat warga.
     */
    public function delete(User $user, Letter $letter): bool
    {
        return $letter->submitted_by === $user->id
            && $letter->status === LetterStatus::Pending
            && ! $letter->approvals()->whereNotNull('action')->exists();
    }

    /**
     * Resolve official aktif milik user, TANPA melempar exception bila
     * tidak ditemukan (beda sengaja dari
     * OfficialRepository::findActiveForUserOrFail() yang dipakai
     * OfficialService — Policy harus selalu balikin boolean, bukan
     * 404/500 tak terduga untuk kombinasi data yang longgar, mis. user
     * ber-role 'rt' tapi baru dibuat dan belum sempat di-assign ke
     * tabel officials).
     */
    private function currentOfficial(User $user, ?string $position = null): ?Official
    {
        $query = Official::query()
            ->where('user_id', $user->id)
            ->where('is_active', true);

        if ($position !== null) {
            $query->where('position', $position);
        }

        return $query->first();
    }

    private function isSameRt(User $user, Letter $letter): bool
    {
        $official = $this->currentOfficial($user, 'rt');

        if (! $official || ! $official->rt_id) {
            return false;
        }

        return $letter->rt_id === $official->rt_id;
    }

    private function isSameRw(User $user, Letter $letter): bool
    {
        $official = $this->currentOfficial($user, 'rw');

        if (! $official || ! $official->rw_id) {
            return false;
        }

        return $letter->rw_id === $official->rw_id;
    }

    /**
     * Desa akun, sama dengan PopulationScope dan daftar surat: Staf,
     * Kades/Sekdes, dan Kasi/Kaur tidak wajib punya baris jabatan aktif untuk
     * melihat surat desanya. Jabatan tetap dicek untuk peran wilayah
     * (RT/RW/Kadus), karena wilayahnya diambil dari jabatan.
     */
    private function isSameVillage(User $user, Letter $letter): bool
    {
        return $user->is_active
            && $user->village_id !== null
            && $letter->village_id === $user->village_id;
    }

    private function isSameHamlet(User $user, Letter $letter): bool
    {
        $official = $this->currentOfficial($user, 'kadus');

        return $official?->hamlet_id !== null
            && $letter->hamlet_id === $official->hamlet_id;
    }

    private function wasApprovedByRt(Letter $letter): bool
    {
        return $letter->approvals()
            ->where('approval_level', 'rt')
            ->where('action', 'approved')
            ->exists();
    }
}
