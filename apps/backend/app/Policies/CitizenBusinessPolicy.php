<?php

namespace App\Policies;

use App\Models\CitizenBusiness;
use App\Models\User;
use App\Support\PopulationScope;

class CitizenBusinessPolicy
{
    /**
     * Data Usaha Warga (baca saja), cakupannya sama dengan Data Penduduk
     * (PopulationScope):
     *  - Staf SIDUTama, Kasi Pemerintahan, Kaur TU & Umum, Kepala Desa,
     *    Sekretaris Desa: seluruh desa, tidak bergantung pada petugas SKU;
     *  - Ketua RT, Ketua RW, Kepala Dusun: usaha milik warga yang saat ini
     *    berdomisili di wilayahnya.
     */
    public function viewAny(User $user): bool
    {
        return PopulationScope::tryFor($user) !== null;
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
