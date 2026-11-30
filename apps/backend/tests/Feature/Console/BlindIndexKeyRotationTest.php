<?php

namespace Tests\Feature\Console;

use App\Models\Citizen;
use App\Models\Family;
use App\Models\Letter;
use App\Models\LetterSignature;
use App\Models\User;
use App\Models\Village;
use App\Repositories\CitizenRepository;
use App\Repositories\FamilyRepository;
use App\Services\LetterSignatureService;
use App\Support\BlindIndex;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Rotasi BLIND_INDEX_KEY: setelah kunci diganti dan `blind-index:rehash`
 * dijalankan, warga, KK, dan saksi tetap ditemukan tanpa kunci lama, dan
 * index lama tidak lagi cocok.
 */
class BlindIndexKeyRotationTest extends TestCase
{
    use RefreshDatabase;

    private const NIK = '3207011501900001';

    private const WITNESS_NIK = '3207011501900002';

    private const NO_KK = '3207011501900003';

    private const NEW_KEY = 'kunci-baru-hasil-rotasi-test-32b';

    public function test_rotating_the_key_and_rehashing_keeps_every_lookup_working(): void
    {
        $village = Village::factory()->create();
        $family = Family::factory()->create(['village_id' => $village->id, 'no_kk' => self::NO_KK]);
        $citizen = Citizen::factory()->create(['village_id' => $village->id, 'nik' => self::NIK, 'family_id' => $family->id]);
        $witnessCitizen = Citizen::factory()->create(['village_id' => $village->id, 'nik' => self::WITNESS_NIK]);
        $witness = User::factory()->create(['role' => 'warga', 'village_id' => $village->id, 'citizen_id' => $witnessCitizen->id]);
        $request = LetterSignature::query()->create([
            'letter_id' => Letter::factory()->create(['village_id' => $village->id])->id,
            'slot_key' => 'nik_saksi',
            'slot_label' => 'Saksi',
            'signer_type' => LetterSignature::SIGNER_WITNESS,
            'method' => LetterSignature::METHOD_CONSENT,
            'status' => LetterSignature::STATUS_PENDING,
            'requested_by' => User::factory()->create(['village_id' => $village->id])->id,
            'target_nik' => self::WITNESS_NIK,
            'target_nik_hash' => $this->nikHash(self::WITNESS_NIK),
            'expires_at' => now()->addDays(7),
        ]);
        $oldIndexes = $this->storedIndexes($citizen, $family, $request);

        $this->rotateKey();

        // Sebelum rehash, index lama tidak cocok dengan kunci baru.
        $this->assertNull(app(CitizenRepository::class)->findByNik(self::NIK));

        $this->artisan('blind-index:rehash', ['--force' => true])->assertExitCode(0);

        $newIndexes = $this->storedIndexes($citizen, $family, $request);
        foreach ($newIndexes as $column => $value) {
            $this->assertNotSame($oldIndexes[$column], $value, "{$column} harus dihitung ulang dengan kunci baru.");
        }
        $this->assertSame(app(BlindIndex::class)->nik(self::NIK), $newIndexes['nik_hash']);

        $this->assertTrue($citizen->is(app(CitizenRepository::class)->findByNik(self::NIK)));
        $this->assertTrue($family->is(app(FamilyRepository::class)->findByNoKk(self::NO_KK)));
        $this->assertSame([$request->id], app(LetterSignatureService::class)->pendingFor($witness->fresh())->modelKeys());
        // Kedua warga berkode kecamatan 320701: ditemukan lewat prefix dengan kunci baru.
        $this->assertEqualsCanonicalizing(
            [$citizen->id, $witnessCitizen->id],
            Citizen::query()->where('nik_prefix6_hash', app(BlindIndex::class)->nikPrefix('320701', 6))->pluck('id')->all(),
        );
        $this->assertFalse(Citizen::query()->where('nik_hash', $oldIndexes['nik_hash'])->exists());
    }

    private function rotateKey(): void
    {
        config(['blind_index.key' => 'base64:'.base64_encode(self::NEW_KEY)]);
        $this->app->forgetInstance(BlindIndex::class);
    }

    /** @return array<string, string> */
    private function storedIndexes(Citizen $citizen, Family $family, LetterSignature $request): array
    {
        $citizen = $citizen->fresh();

        return [
            'nik_hash' => $citizen->nik_hash,
            'nik_prefix6_hash' => $citizen->nik_prefix6_hash,
            'nik_prefix12_hash' => $citizen->nik_prefix12_hash,
            'no_kk_hash' => $family->fresh()->no_kk_hash,
            'target_nik_hash' => $request->fresh()->target_nik_hash,
        ];
    }
}
