<?php

namespace Tests\Feature;

use App\Models\Citizen;
use App\Models\HealthCondition;
use App\Models\User;
use App\Models\Village;
use App\Services\HealthConditionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Katalog Disabilitas & Penyakit (/api/health-conditions): dibaca semua
 * pengguna desa, dikelola Staf SIDUTama dan Kasi Pemerintahan.
 */
class HealthConditionEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Village $village;

    protected function setUp(): void
    {
        parent::setUp();

        $this->village = Village::factory()->create();
    }

    private function user(string $role, ?Village $village = null): User
    {
        return User::factory()->create(['role' => $role, 'village_id' => ($village ?? $this->village)->id]);
    }

    public static function managers(): array
    {
        return [['staf_sid'], ['kasi_pemerintahan']];
    }

    #[DataProvider('managers')]
    public function test_managers_create_rename_deactivate_and_delete(string $role): void
    {
        $manager = $this->user($role);

        $id = $this->actingAs($manager)
            ->postJson('/api/health-conditions', ['category' => 'penyakit', 'name' => '  Hipertensi  '])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Hipertensi')
            ->assertJsonPath('data.category', 'penyakit')
            ->json('data.id');

        $this->actingAs($manager)
            ->postJson('/api/health-conditions', ['category' => 'disabilitas', 'name' => 'HIPERTENSI'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('name');

        $this->actingAs($manager)
            ->patchJson("/api/health-conditions/{$id}", ['name' => 'Hipertensi Kronis', 'is_active' => false])
            ->assertOk()
            ->assertJsonPath('data.is_active', false);

        $this->actingAs($manager)->getJson('/api/health-conditions')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($manager)->getJson('/api/health-conditions?include_inactive=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.citizens_count', 0);

        $this->actingAs($manager)->deleteJson("/api/health-conditions/{$id}")->assertOk();
        $this->assertDatabaseMissing('health_conditions', ['id' => $id]);
    }

    public function test_other_roles_only_read_active_items_of_their_village(): void
    {
        $this->getJson('/api/health-conditions')->assertUnauthorized();

        HealthCondition::factory()->create(['village_id' => $this->village->id, 'name' => 'Asma', 'category' => 'penyakit']);
        HealthCondition::factory()->create(['village_id' => $this->village->id, 'name' => 'Lama', 'is_active' => false]);
        HealthCondition::factory()->create(['name' => 'Desa Lain']);
        $item = HealthCondition::query()->where('name', 'Asma')->first();

        foreach (['rt', 'kaur_tu_umum', 'kepala_desa', 'warga'] as $role) {
            $user = $this->user($role);

            $this->actingAs($user)->getJson('/api/health-conditions?include_inactive=1')
                ->assertOk()
                ->assertJsonCount(1, 'data')
                ->assertJsonPath('data.0.name', 'Asma')
                ->assertJsonMissingPath('data.0.citizens_count');
            $this->actingAs($user)->postJson('/api/health-conditions', ['category' => 'penyakit', 'name' => 'Baru'])->assertForbidden();
            $this->actingAs($user)->patchJson("/api/health-conditions/{$item->id}", ['name' => 'Ubah'])->assertForbidden();
            $this->actingAs($user)->deleteJson("/api/health-conditions/{$item->id}")->assertForbidden();
        }
    }

    public function test_item_used_by_a_citizen_cannot_be_deleted_and_is_counted(): void
    {
        $manager = $this->user('staf_sid');
        $item = HealthCondition::factory()->create(['village_id' => $this->village->id]);
        $other = HealthCondition::factory()->create(['village_id' => $this->village->id]);
        Citizen::factory()->create(['village_id' => $this->village->id, 'health_condition_ids' => [$item->id]]);
        Citizen::factory()->create(['village_id' => $this->village->id, 'health_condition_ids' => [$item->id, $other->id]]);

        $this->actingAs($manager)->deleteJson("/api/health-conditions/{$item->id}")
            ->assertConflict()
            ->assertJsonPath('message', fn (string $message) => str_contains($message, '2 warga'));

        $counts = collect($this->actingAs($manager)->getJson('/api/health-conditions?include_inactive=1')->json('data'))
            ->pluck('citizens_count', 'id');
        $this->assertSame(2, $counts[$item->id]);
        $this->assertSame(1, $counts[$other->id]);
    }

    public function test_items_of_another_village_are_not_found(): void
    {
        $foreign = HealthCondition::factory()->create();

        $this->actingAs($this->user('staf_sid'))
            ->patchJson("/api/health-conditions/{$foreign->id}", ['name' => 'X'])
            ->assertNotFound();
    }

    public function test_store_requires_a_valid_category(): void
    {
        $this->actingAs($this->user('staf_sid'))
            ->postJson('/api/health-conditions', ['category' => 'lainnya', 'name' => 'X'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('category');
    }

    public function test_defaults_cover_both_categories_and_are_idempotent(): void
    {
        $service = app(HealthConditionService::class);
        $service->seedDefaultsForVillage($this->village);
        $service->seedDefaultsForVillage($this->village);

        $items = HealthCondition::query()->where('village_id', $this->village->id)->get();
        $this->assertCount(count(HealthConditionService::DEFAULTS), $items);
        $this->assertTrue($items->contains('name', 'Disabilitas Sensorik Netra'));
        $this->assertTrue($items->contains('name', 'Hipertensi'));
        $this->assertSame(['disabilitas', 'penyakit'], $items->pluck('category.value')->unique()->sort()->values()->all());
    }
}
