<?php

namespace Database\Seeders;

use App\Models\Village;
use App\Services\HealthConditionService;
use Illuminate\Database\Seeder;

class HealthConditionSeeder extends Seeder
{
    public function run(HealthConditionService $service): void
    {
        Village::query()->each(
            fn (Village $village) => $service->seedDefaultsForVillage($village)
        );
    }
}
