<?php

namespace Tests\Feature\Console;

use App\Models\Citizen;
use App\Models\CitizenDataSubmission;
use App\Models\CitizenDataSubmissionMember;
use App\Models\Family;
use App\Models\Letter;
use App\Models\LetterSignature;
use App\Models\Rt;
use App\Models\User;
use App\Models\Village;
use App\Repositories\CitizenRepository;
use App\Repositories\FamilyRepository;
use App\Services\LetterSignatureService;
use App\Support\BlindIndex;
use Illuminate\Contracts\Foundation\MaintenanceMode;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

/**
 * Jalur upgrade: database yang masih berisi hash SHA-256 tanpa kunci
 * (termasuk saksi lama tanpa target_nik) dihitung ulang menjadi blind
 * index berkunci oleh `blind-index:rehash`.
 */
class BlindIndexRehashCommandTest extends TestCase
{
    use RefreshDatabase;

    private const CITIZEN_NIK = '3207010101900001';

    /** Warga ber-akun yang diminta menjadi saksi (consent). */
    private const WITNESS_NIK = '3207010101900002';

    /** Saksi manual (di luar data penduduk) yang masih terpasang di isian surat. */
    private const MANUAL_NIK = '3207010101900003';

    /** Saksi manual lama yang sudah diganti: NIK-nya tidak tersimpan di mana pun. */
    private const REPLACED_NIK = '3207010101900004';

    /** Saksi baru (sudah punya target_nik) dengan index dari kunci lain. */
    private const NEW_WITNESS_NIK = '3207010101900006';

    private const NO_KK = '3207010101900005';

    private Citizen $citizen;

    private Family $family;

    private User $witness;

    private Letter $letter;

    /** @var array<string, LetterSignature> */
    private array $signatures = [];

    protected function setUp(): void
    {
        parent::setUp();

        $village = Village::factory()->create();
        $this->family = Family::factory()->create(['village_id' => $village->id, 'no_kk' => self::NO_KK]);
        $this->citizen = Citizen::factory()->create(['village_id' => $village->id, 'nik' => self::CITIZEN_NIK, 'family_id' => $this->family->id]);
        $witnessCitizen = Citizen::factory()->create(['village_id' => $village->id, 'nik' => self::WITNESS_NIK]);
        $this->witness = User::factory()->create(['role' => 'warga', 'village_id' => $village->id, 'citizen_id' => $witnessCitizen->id]);
        $applicant = User::factory()->create(['role' => 'warga', 'village_id' => $village->id]);
        $this->letter = Letter::factory()->create([
            'village_id' => $village->id,
            'payload' => ['nik_saksi_1' => self::WITNESS_NIK, 'nik_saksi_2' => self::MANUAL_NIK],
        ]);

        $base = [
            'letter_id' => $this->letter->id,
            'signer_type' => LetterSignature::SIGNER_WITNESS,
            'requested_by' => $applicant->id,
        ];
        $this->signatures = [
            'consent' => LetterSignature::query()->create([...$base, 'slot_key' => 'nik_saksi_1', 'slot_label' => 'Saksi 1',
                'method' => LetterSignature::METHOD_CONSENT, 'status' => LetterSignature::STATUS_PENDING, 'expires_at' => now()->addDays(7)]),
            'replaced' => LetterSignature::query()->create([...$base, 'slot_key' => 'nik_saksi_2', 'slot_label' => 'Saksi 2',
                'method' => LetterSignature::METHOD_MANUAL, 'status' => LetterSignature::STATUS_SIGNED, 'signer_name' => 'Saksi Lama']),
            'manual' => LetterSignature::query()->create([...$base, 'slot_key' => 'nik_saksi_2', 'slot_label' => 'Saksi 2',
                'method' => LetterSignature::METHOD_MANUAL, 'status' => LetterSignature::STATUS_SIGNED, 'signer_name' => 'Saksi Luar']),
            'new' => LetterSignature::query()->create([...$base, 'slot_key' => 'nik_saksi_3', 'slot_label' => 'Saksi 3',
                'method' => LetterSignature::METHOD_MANUAL, 'status' => LetterSignature::STATUS_SIGNED, 'signer_name' => 'Saksi Baru',
                'target_nik' => self::NEW_WITNESS_NIK]),
        ];

        $this->simulateLegacyDatabase();
    }

    public function test_rehash_upgrades_sha256_indexes_and_recovers_old_witnesses(): void
    {
        $updatedAt = DB::table('citizens')->where('id', $this->citizen->id)->value('updated_at');
        $auditEntries = DB::table('activity_log')->count();
        $this->travel(2)->hours();

        $this->artisan('blind-index:rehash', ['--force' => true, '--chunk' => 1])
            ->expectsOutputToContain('Saksi lama tanpa NIK asal: 1 dipulihkan dari data warga, 1 dari isian surat, 1 tidak terpulihkan')
            ->assertExitCode(0);

        // Warga dan KK ditemukan lewat HMAC; hash lama tidak cocok lagi.
        $this->assertSame($this->nikHash(self::CITIZEN_NIK), $this->citizen->fresh()->nik_hash);
        $this->assertSame($this->noKkHash(self::NO_KK), $this->family->fresh()->no_kk_hash);
        $this->assertTrue($this->citizen->is(app(CitizenRepository::class)->findByNik(self::CITIZEN_NIK)));
        $this->assertTrue($this->family->is(app(FamilyRepository::class)->findByNoKk(self::NO_KK)));
        $this->assertFalse(Citizen::query()->where('nik_hash', hash('sha256', self::CITIZEN_NIK))->exists());
        $this->assertFalse(Family::query()->where('no_kk_hash', hash('sha256', self::NO_KK))->exists());

        // Saksi ber-akun: dipulihkan dari data warga dan kembali muncul di daftar tunggunya.
        $consent = $this->signatures['consent']->fresh();
        $this->assertSame(self::WITNESS_NIK, $consent->target_nik);
        $this->assertSame($this->nikHash(self::WITNESS_NIK), $consent->target_nik_hash);
        $this->assertSame([$consent->id], app(LetterSignatureService::class)->pendingFor($this->witness->fresh())->modelKeys());

        // Saksi manual yang masih terpasang: dipulihkan dari isian surat.
        $manual = $this->signatures['manual']->fresh();
        $this->assertSame(self::MANUAL_NIK, $manual->target_nik);
        $this->assertSame($this->nikHash(self::MANUAL_NIK), $manual->target_nik_hash);

        // Saksi manual yang sudah diganti: tidak terpulihkan, index dikosongkan.
        $replaced = $this->signatures['replaced']->fresh();
        $this->assertNull($replaced->target_nik);
        $this->assertNull($replaced->target_nik_hash);

        // Saksi baru: dihitung ulang dari target_nik.
        $this->assertSame($this->nikHash(self::NEW_WITNESS_NIK), $this->signatures['new']->fresh()->target_nik_hash);

        // Tanpa entri audit dan tanpa mengubah updated_at.
        $this->assertSame($auditEntries, DB::table('activity_log')->count());
        $this->assertSame($updatedAt, DB::table('citizens')->where('id', $this->citizen->id)->value('updated_at'));
    }

    public function test_running_rehash_again_changes_nothing(): void
    {
        $this->artisan('blind-index:rehash', ['--force' => true])->assertExitCode(0);
        $snapshot = $this->indexSnapshot();

        $this->artisan('blind-index:rehash', ['--force' => true])
            ->expectsOutputToContain('Saksi lama tanpa NIK asal: 0')
            ->assertExitCode(0);

        $this->assertSame($snapshot, $this->indexSnapshot());
    }

    public function test_rehash_refuses_to_run_outside_maintenance_mode_without_force(): void
    {
        $this->artisan('blind-index:rehash')
            ->expectsOutputToContain('maintenance mode')
            ->assertExitCode(1);

        $this->assertSame(hash('sha256', self::CITIZEN_NIK), $this->citizen->fresh()->nik_hash);
    }

    public function test_rehash_runs_in_maintenance_mode_without_force(): void
    {
        $this->app->instance(MaintenanceMode::class, new class implements MaintenanceMode
        {
            public function activate(array $payload): void {}

            public function deactivate(): void {}

            public function active(): bool
            {
                return true;
            }

            public function data(): array
            {
                return [];
            }
        });

        $this->artisan('blind-index:rehash')->assertExitCode(0);

        $this->assertSame($this->nikHash(self::CITIZEN_NIK), $this->citizen->fresh()->nik_hash);
    }

    public function test_rehash_rejects_an_invalid_chunk_size(): void
    {
        $this->artisan('blind-index:rehash', ['--force' => true, '--chunk' => '0'])
            ->expectsOutputToContain('--chunk')
            ->assertExitCode(1);
    }

    public function test_rehash_covers_citizen_data_submissions(): void
    {
        $rt = Rt::factory()->create();
        $submission = CitizenDataSubmission::query()->create([
            'village_id' => $rt->village_id,
            'rt_id' => $rt->id,
            'scope' => CitizenDataSubmission::SCOPE_PERSON,
            'no_kk' => '3207010101900099',
            'family_address' => 'Jl. Mawar 1',
            'phone' => '081234567890',
            'claim_token_hash' => CitizenDataSubmission::hashToken('token-lama'),
            'code' => CitizenDataSubmission::generateCode(),
            'status' => CitizenDataSubmission::STATUS_PENDING,
        ]);
        $member = CitizenDataSubmissionMember::query()->create([
            'citizen_data_submission_id' => $submission->id,
            'nik' => '3207010101900098',
            'name' => 'Pengaju',
            'date_of_birth' => '1990-01-01',
            'gender' => 'L',
            'family_role' => 'kepala_keluarga',
            'is_applicant' => true,
        ]);

        // Index dari kunci lama (sebelum rotasi).
        DB::table('citizen_data_submissions')->where('id', $submission->id)->update(['no_kk_hash' => str_repeat('a', 64)]);
        DB::table('citizen_data_submission_members')->where('id', $member->id)->update(['nik_hash' => str_repeat('b', 64)]);

        $this->artisan('blind-index:rehash', ['--force' => true])->assertExitCode(0);

        $this->assertSame($this->noKkHash('3207010101900099'), $submission->fresh()->no_kk_hash);
        $this->assertSame($this->nikHash('3207010101900098'), $member->fresh()->nik_hash);

        // Satu pengajuan menunggu per No KK tetap dijaga setelah rotasi.
        $this->expectException(UniqueConstraintViolationException::class);
        CitizenDataSubmission::query()->create([
            ...$submission->only(['village_id', 'rt_id', 'scope', 'family_address', 'status']),
            'no_kk' => '3207010101900099',
            'phone' => '081234567890',
            'claim_token_hash' => CitizenDataSubmission::hashToken('token-baru'),
            'code' => CitizenDataSubmission::generateCode(),
        ]);
    }

    public function test_rehash_fails_clearly_without_a_key(): void
    {
        config(['blind_index.key' => null]);
        $this->app->forgetInstance(BlindIndex::class);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('BLIND_INDEX_KEY belum diatur.');

        $this->artisan('blind-index:rehash', ['--force' => true])->run();
    }

    /**
     * Keadaan database sebelum peralihan: index SHA-256 tanpa kunci dan saksi
     * tanpa target_nik. Ditulis langsung ke tabel seperti data lama.
     */
    private function simulateLegacyDatabase(): void
    {
        DB::table('citizens')->where('id', $this->citizen->id)->update(['nik_hash' => hash('sha256', self::CITIZEN_NIK)]);
        DB::table('citizens')->where('nik_hash', $this->nikHash(self::WITNESS_NIK))->update(['nik_hash' => hash('sha256', self::WITNESS_NIK)]);
        DB::table('families')->where('id', $this->family->id)->update(['no_kk_hash' => hash('sha256', self::NO_KK)]);

        foreach (['consent' => self::WITNESS_NIK, 'replaced' => self::REPLACED_NIK, 'manual' => self::MANUAL_NIK] as $key => $nik) {
            DB::table('letter_signatures')->where('id', $this->signatures[$key]->id)
                ->update(['target_nik' => null, 'target_nik_hash' => hash('sha256', $nik)]);
        }

        // Index dari kunci lain (mis. sebelum rotasi): harus dihitung ulang dari target_nik.
        DB::table('letter_signatures')->where('id', $this->signatures['new']->id)
            ->update(['target_nik_hash' => str_repeat('0', 64)]);
    }

    /** @return array<string, mixed> */
    private function indexSnapshot(): array
    {
        $rows = fn (string $table, array $columns): array => DB::table($table)->orderBy('id')->get($columns)
            ->map(fn (object $row): array => (array) $row)->all();

        return [
            'citizens' => $rows('citizens', ['id', 'nik_hash', 'updated_at']),
            'families' => $rows('families', ['id', 'no_kk_hash', 'updated_at']),
            'signatures' => $rows('letter_signatures', ['id', 'target_nik_hash', 'updated_at']),
            'witness_niks' => LetterSignature::query()->orderBy('id')->get()->map(fn (LetterSignature $row) => $row->target_nik)->all(),
        ];
    }
}
