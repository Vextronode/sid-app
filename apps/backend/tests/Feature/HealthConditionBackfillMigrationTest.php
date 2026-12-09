<?php

namespace Tests\Feature;

use App\Models\Citizen;
use App\Models\HealthCondition;
use App\Models\Village;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Migration pengganti teks disabilitas (citizens.disability) dengan id
 * Katalog Disabilitas & Penyakit: tidak ada data lama yang hilang.
 */
class HealthConditionBackfillMigrationTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'database/migrations/2026_12_09_090100_replace_citizen_disability_with_health_conditions.php';

    public function test_old_disability_text_is_linked_to_catalog_items_without_losing_data(): void
    {
        $village = Village::factory()->create();
        $netra = HealthCondition::factory()->create(['village_id' => $village->id, 'category' => 'disabilitas', 'name' => 'Disabilitas Sensorik Netra']);
        $known = Citizen::factory()->create(['village_id' => $village->id]);
        $custom = Citizen::factory()->create(['village_id' => $village->id]);
        $sameCustom = Citizen::factory()->create(['village_id' => $village->id]);
        $flagOnly = Citizen::factory()->create(['village_id' => $village->id]);
        $healthy = Citizen::factory()->create(['village_id' => $village->id]);

        // Kembalikan bentuk tabel sebelum migration, lalu isi data lama.
        $migration = require base_path(self::MIGRATION);
        Schema::table('citizens', function (Blueprint $table) {
            $table->dropColumn('health_condition_ids');
            $table->text('disability')->nullable();
        });
        $legacy = fn (Citizen $citizen, ?string $text, bool $flag) => DB::table('citizens')->where('id', $citizen->id)->update([
            'disability' => $text === null ? null : Crypt::encryptString($text),
            'has_disorder' => Crypt::encryptString($flag ? '1' : '0'),
        ]);
        $legacy($known, 'disabilitas sensorik NETRA', true);
        $legacy($custom, 'Tuna daksa', true);
        $legacy($sameCustom, 'TUNA DAKSA', true);
        $legacy($flagOnly, null, true);
        $legacy($healthy, null, false);

        $migration->up();

        $this->assertFalse(Schema::hasColumn('citizens', 'disability'));
        $daksa = HealthCondition::query()->where('village_id', $village->id)->where('name', 'Tuna daksa')->firstOrFail();
        $other = HealthCondition::query()->where('village_id', $village->id)->where('name', 'Disabilitas Lainnya')->firstOrFail();
        $this->assertSame('disabilitas', $daksa->category->value);

        $this->assertSame([$netra->id], $known->fresh()->health_condition_ids);
        $this->assertSame([$daksa->id], $custom->fresh()->health_condition_ids);
        $this->assertSame([$daksa->id], $sameCustom->fresh()->health_condition_ids);
        $this->assertSame([$other->id], $flagOnly->fresh()->health_condition_ids);
        $this->assertTrue($flagOnly->fresh()->has_disorder);
        $this->assertNull($healthy->fresh()->health_condition_ids);
        $this->assertFalse($healthy->fresh()->has_disorder);
        $this->assertSame('Tuna daksa', $custom->fresh()->disability);

        // Disimpan terenkripsi.
        $raw = DB::table('citizens')->where('id', $custom->id)->value('health_condition_ids');
        $this->assertSame('['.$daksa->id.']', Crypt::decryptString($raw));
    }
}
