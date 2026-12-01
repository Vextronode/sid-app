<?php

namespace App\Policies;

use App\Enums\AssignedRole;
use App\Enums\UserRole;
use App\Models\CitizenBusiness;
use App\Models\LetterType;
use App\Models\User;
use App\Support\PopulationScope;

class CitizenBusinessPolicy
{
    /**
     * Data Usaha Warga (baca saja):
     *  - Staf SIDUTama, Kepala Desa, Sekretaris Desa: seluruh desa;
     *  - petugas yang ditugaskan pada SKU desanya (letter_types.assigned_role
     *    milik A01; NULL = Kasi Pemerintahan dan Kaur TU & Umum, seperti
     *    LetterPolicy): seluruh desa. Akses ikut pindah bila kategori SKU
     *    diubah;
     *  - Ketua RT, Ketua RW, Kepala Dusun: usaha milik warga yang saat ini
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

        $sku = LetterType::query()
            ->where('village_id', $user->village_id)
            ->where('code', CitizenBusiness::SOURCE_LETTER_TYPE_CODE)
            ->first(['id', 'assigned_role']);

        return $sku !== null
            && ($sku->assigned_role === null || $sku->assigned_role === $user->role);
    }

    public function view(User $user, CitizenBusiness $business): bool
    {
        if ($business->village_id !== $user->village_id || ! $this->viewAny($user)) {
            return false;
        }

        $area = PopulationScope::areaFor($user);

        return $area === null || ($business->citizen !== null && $area->includes($business->citizen));
    }

    /** Daftar atau daftar ulang ke Cimart: hanya warga pemilik usaha. */
    public function requestCimart(User $user, CitizenBusiness $business): bool
    {
        return $this->owns($user, $business);
    }

    public function cancelCimart(User $user, CitizenBusiness $business): bool
    {
        return $this->owns($user, $business);
    }

    private function owns(User $user, CitizenBusiness $business): bool
    {
        return $user->is_active
            && $user->citizen_id !== null
            && $business->citizen_id === $user->citizen_id;
    }
}
