<?php

namespace App\Policies;

use App\Enums\AssignedRole;
use App\Enums\UserRole;
use App\Models\LetterType;
use App\Models\MigrantWorker;
use App\Models\User;
use App\Support\PopulationScope;

class MigrantWorkerPolicy
{
    /**
     * Data CPMI (baca saja):
     *  - Staf SIDUTama, Kepala Desa/Sekdes (yang menyetujui pengajuannya),
     *    dan petugas yang ditugaskan pada F11 (letter_types.assigned_role;
     *    NULL = Kasi Pemerintahan dan Kaur TU & Umum, seperti LetterPolicy):
     *    seluruh desa;
     *  - Ketua RT, Ketua RW, Kepala Dusun: CPMI warga yang saat ini
     *    berdomisili di wilayahnya (PopulationScope).
     */
    public function viewAny(User $user): bool
    {
        if (! $user->is_active || $user->village_id === null) {
            return false;
        }

        if (in_array($user->role, [UserRole::StafSid->value, UserRole::KepalaDesa->value, UserRole::SekretarisDesa->value], true)) {
            return true;
        }

        if (PopulationScope::areaFor($user) !== null) {
            return true;
        }

        if (! in_array($user->role, array_column(AssignedRole::cases(), 'value'), true)) {
            return false;
        }

        $type = LetterType::query()
            ->where('village_id', $user->village_id)
            ->where('code', MigrantWorker::SOURCE_LETTER_TYPE_CODE)
            ->first(['id', 'assigned_role']);

        $assigned = $type?->assigned_role;
        $assigned = $assigned instanceof \BackedEnum ? $assigned->value : $assigned;

        return $type !== null && ($assigned === null || $assigned === $user->role);
    }

    /** Petugas desa yang sama, atau warga pemilik data. */
    public function view(User $user, MigrantWorker $worker): bool
    {
        if ($user->is_active && $user->citizen_id !== null && $worker->citizen_id === $user->citizen_id) {
            return true;
        }

        if ($worker->village_id !== $user->village_id || ! $this->viewAny($user)) {
            return false;
        }

        $area = PopulationScope::areaFor($user);

        return $area === null || ($worker->citizen !== null && $area->includes($worker->citizen));
    }
}
