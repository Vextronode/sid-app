<?php

namespace Database\Factories;

use App\Enums\HealthConditionCategory;
use App\Models\HealthCondition;
use App\Models\Village;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<HealthCondition>
 */
class HealthConditionFactory extends Factory
{
    public function definition(): array
    {
        return [
            'village_id' => Village::factory(),
            'category' => fake()->randomElement(HealthConditionCategory::cases()),
            'name' => 'Kondisi '.fake()->unique()->numerify('#####'),
            'is_active' => true,
            'sort_order' => 0,
        ];
    }
}
