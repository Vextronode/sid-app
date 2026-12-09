<?php

namespace Tests\Feature;

use App\Exports\CitizensTemplateExport;
use App\Imports\Support\CitizenImportColumns;
use App\Models\Citizen;
use App\Models\HealthCondition;
use App\Models\Rt;
use App\Models\User;
use App\Models\Village;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\TestCase;

/**
 * Dokumen & keterangan tambahan warga (F-1.01): gelar, akta lahir,
 * perkawinan, perceraian, dan kondisi kesehatan (Katalog Disabilitas &
 * Penyakit). Nomor akta dan daftar kondisi disimpan terenkripsi.
 */
class CitizenDocumentFieldsTest extends TestCase
{
    use RefreshDatabase;

    private User $petugas;

    private Rt $rt;

    protected function setUp(): void
    {
        parent::setUp();

        $village = Village::factory()->create();
        $this->petugas = User::factory()->create(['role' => 'staf_sid', 'village_id' => $village->id]);
        $this->rt = Rt::factory()->create();
    }

    public function test_store_saves_the_document_fields_and_encrypts_the_numbers(): void
    {
        $netra = $this->condition('Tuna netra');

        $id = $this->actingAs($this->petugas)
            ->postJson('/api/citizens', [
                ...$this->person(),
                'title_front' => 'Dr.',
                'title_back' => 'S.Pd.',
                'birth_certificate_number' => '3207-LT-01011990-0001',
                'marriage_certificate_number' => '123/45/X/2015',
                'marriage_date' => '2015-10-10',
                'health_condition_ids' => [$netra->id],
            ])
            ->assertCreated()
            ->assertJsonPath('data.title_back', 'S.Pd.')
            ->assertJsonPath('data.birth_certificate_number', '3207-LT-01011990-0001')
            ->assertJsonPath('data.marriage_date', '2015-10-10')
            ->assertJsonPath('data.has_disorder', true)
            ->assertJsonPath('data.health_condition_ids', [$netra->id])
            ->assertJsonPath('data.health_conditions.0.name', 'Tuna netra')
            ->assertJsonPath('data.disability', 'Tuna netra')
            ->json('data.id');

        // Tersimpan terenkripsi di database, terbaca utuh lewat model.
        $raw = DB::table('citizens')->where('id', $id)->first();
        foreach (['birth_certificate_number', 'marriage_certificate_number', 'health_condition_ids'] as $column) {
            $this->assertNotNull($raw->{$column});
            $this->assertStringNotContainsString('3207-LT', $raw->{$column});
            $this->assertStringNotContainsString((string) json_encode([$netra->id]), $raw->{$column});
        }
        $this->assertSame('123/45/X/2015', Citizen::query()->findOrFail($id)->marriage_certificate_number);
    }

    public function test_health_conditions_come_from_the_village_catalog_and_drive_the_disorder_flag(): void
    {
        $rungu = $this->condition('Tuna rungu');
        $diabetes = $this->condition('Diabetes Melitus', 'penyakit');
        $inactive = $this->condition('Lama', 'penyakit', false);
        $foreign = HealthCondition::factory()->create();

        // Isian surat lama: ada kelainan tanpa jenis tetap ditolak.
        $this->actingAs($this->petugas)
            ->postJson('/api/citizens', [...$this->person(), 'has_disorder' => true])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('disability');

        foreach ([[$foreign->id], [$inactive->id]] as $ids) {
            $this->actingAs($this->petugas)
                ->postJson('/api/citizens', [...$this->person(), 'health_condition_ids' => $ids])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('health_condition_ids');
        }

        $id = $this->actingAs($this->petugas)
            ->postJson('/api/citizens', [...$this->person(), 'health_condition_ids' => [$diabetes->id, $rungu->id]])
            ->assertCreated()
            ->assertJsonPath('data.has_disorder', true)
            ->assertJsonCount(2, 'data.health_conditions')
            ->json('data.id');

        // Teks dari isian surat dicocokkan ke katalog tanpa membedakan huruf.
        $this->actingAs($this->petugas)
            ->patchJson("/api/citizens/{$id}", ['has_disorder' => true, 'disability' => 'tuna RUNGU'])
            ->assertOk()
            ->assertJsonPath('data.health_condition_ids', [$rungu->id]);

        $this->actingAs($this->petugas)
            ->patchJson("/api/citizens/{$id}", ['has_disorder' => true, 'disability' => 'Tuna wicara'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('disability');

        // Tidak ada kelainan lagi: daftar kondisi ikut dikosongkan.
        $this->actingAs($this->petugas)
            ->patchJson("/api/citizens/{$id}", ['has_disorder' => false])
            ->assertOk()
            ->assertJsonPath('data.has_disorder', false)
            ->assertJsonPath('data.health_condition_ids', [])
            ->assertJsonPath('data.disability', null);
    }

    public function test_import_reads_the_document_columns_of_the_template(): void
    {
        $this->condition('Tuna daksa');

        $this->assertContains('birth_certificate_number', CitizenImportColumns::SYSTEM_FIELDS);
        $this->assertContains('disability', CitizenImportColumns::SYSTEM_FIELDS);
        $this->assertContains('NO AKTA LAHIR', CitizensTemplateExport::headings());
        $this->assertContains('DISABILITAS/PENYAKIT', CitizensTemplateExport::headings());

        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->fromArray(['nik', 'name', 'date_of_birth', 'gender', 'address', 'rt_id', 'title_back', 'birth_certificate_number', 'has_disorder', 'disability'], null, 'A1');
        $sheet->fromArray([
            ['3201012345670011', 'Warga Satu', '1990-05-12', 'P', 'Jl. Merdeka 1', $this->rt->id, 'S.Kom.', '3207-LT-12051990-0002', '1', 'Tuna daksa, Asma'],
            // Ada kelainan tanpa jenis: baris tetap diimpor dengan peringatan.
            ['3201012345670012', 'Warga Dua', '1991-06-13', 'L', 'Jl. Merdeka 2', $this->rt->id, '', '', '1', ''],
        ], null, 'A2');
        $path = tempnam(sys_get_temp_dir(), 'citizens_import_').'.xlsx';
        (new Xlsx($spreadsheet))->save($path);

        $this->actingAs($this->petugas)
            ->postJson('/api/citizens/import', ['file' => new UploadedFile($path, 'warga.xlsx', null, null, true)])
            ->assertOk()
            ->assertJsonPath('data.success_count', 2)
            ->assertJsonPath('data.error_count', 0)
            ->assertJsonPath('data.warning_count', 2);

        $citizen = Citizen::query()->where('nik_hash', $this->nikHash('3201012345670011'))->firstOrFail();
        $this->assertSame('S.Kom.', $citizen->title_back);
        $this->assertSame('3207-LT-12051990-0002', $citizen->birth_certificate_number);
        $this->assertTrue($citizen->has_disorder);
        // "Asma" tidak ada di katalog desa ini: dilewati dengan peringatan.
        $this->assertSame('Tuna daksa', $citizen->disability);
        $this->assertFalse(Citizen::query()->where('nik_hash', $this->nikHash('3201012345670012'))->firstOrFail()->has_disorder);
    }

    private function condition(string $name, string $category = 'disabilitas', bool $active = true): HealthCondition
    {
        return HealthCondition::factory()->create([
            'village_id' => $this->petugas->village_id,
            'category' => $category,
            'name' => $name,
            'is_active' => $active,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function person(): array
    {
        return [
            'nik' => '3201012345670001',
            'name' => 'Siti Aminah',
            'date_of_birth' => '1990-05-12',
            'gender' => 'P',
            'address' => 'Jl. Merdeka No. 10',
            'rt_id' => $this->rt->id,
        ];
    }

    public function test_document_numbers_are_whole_only_for_population_managers_and_the_owner(): void
    {
        $villageId = $this->petugas->village_id;
        $birth = '3201-LT-12052010-0042';
        $marriage = '1234/56/VII/2015';
        $citizen = Citizen::factory()->create([
            'village_id' => $villageId,
            'rt_id' => $this->rt->id,
            'birth_certificate_number' => $birth,
            'marriage_certificate_number' => $marriage,
        ]);
        $masked = fn (string $number): string => str_repeat('*', strlen($number) - 4).substr($number, -4);
        $row = fn (User $user): array => collect($this->actingAs($user)->getJson('/api/citizens?per_page=50')->assertOk()->json('data'))
            ->firstWhere('id', $citizen->id);

        $kasi = $this->makeUserWithOfficialAssignment('kasi_pemerintahan', 'kasi_pemerintahan', $villageId);
        $kaur = $this->makeUserWithOfficialAssignment('kaur_tu_umum', 'kaur_tu_umum', $villageId);
        $rt = $this->makeUserWithOfficialAssignment('rt', 'rt', $villageId, ['rt_id' => $this->rt->id]);

        // Pengelola data kependudukan melihat nomor utuh.
        foreach ([$this->petugas, $kasi] as $manager) {
            $this->assertSame([$birth, $marriage], [$row($manager)['birth_certificate_number'], $row($manager)['marriage_certificate_number']]);
        }

        // Pembaca lain melihat versi tersamar (empat karakter terakhir).
        foreach ([$kaur, $rt] as $reader) {
            $this->assertSame(
                [$masked($birth), $masked($marriage)],
                [$row($reader)['birth_certificate_number'], $row($reader)['marriage_certificate_number']],
            );
        }

        // Pemilik data melihat nomornya sendiri utuh di profil akunnya.
        $owner = User::factory()->create(['role' => 'warga', 'village_id' => $villageId, 'citizen_id' => $citizen->id]);
        $this->actingAs($owner)->getJson('/api/user')
            ->assertOk()
            ->assertJsonPath('data.citizen.birth_certificate_number', $birth);
    }
}
