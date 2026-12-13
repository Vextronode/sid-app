<?php

namespace App\Policies;

use App\Models\MigrantWorker;
use App\Models\User;
use App\Support\PopulationScope;

class MigrantWorkerPolicy
{
    /**
     * Data CPMI (baca saja), cakupannya sama dengan Data Penduduk
     * (PopulationScope):
     *  - Staf SIDUTama, Kasi Pemerintahan, Kaur TU & Umum, Kepala Desa,
     *    Sekretaris Desa: seluruh desa, tidak bergantung pada petugas F11;
     *  - Ketua RT, Ketua RW, Kepala Dusun: CPMI warga yang saat ini
     *    berdomisili di wilayahnya.
     */
    public function viewAny(User $user): bool
    {
        return PopulationScope::tryFor($user) !== null;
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
