<?php

namespace Tests\Feature;

use App\Models\Citizen;
use App\Models\Family;
use App\Models\HealthCondition;
use App\Models\Occupation;
use App\Models\Official;
use App\Models\Rt;
use App\Models\Rw;
use App\Models\User;
use App\Models\Village;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Filter Data Penduduk (GET /api/citizens): umur, jenis kelamin, status
 * dalam KK, domisili, status aktif, perkawinan, pendidikan, pekerjaan,
 * dan kepemilikan KK. Umur dihitung dari tanggal lahir terenkripsi.
 */
class CitizenListFilterTest extends TestCase
{
    use RefreshDatabase;

    private Village $village;

    private Rt $rtOne;

    private Rt $rtTwo;

    private User $staff;

    protected function setUp(): void
    {
        parent::setUp();

        $this->travelTo(Carbon::parse('2026-12-09 10:00:00'));

        $this->village = Village::factory()->create();
        $rw = Rw::factory()->create(['village_id' => $this->village->id]);
        $this->rtOne = Rt::factory()->create(['rw_id' => $rw->id, 'village_id' => $this->village->id]);
        $this->rtTwo = Rt::factory()->create(['rw_id' => $rw->id, 'village_id' => $this->village->id]);
        $this->staff = User::factory()->create(['role' => 'staf_sid', 'village_id' => $this->village->id]);
    }

    public static function ageFilters(): array
    {
        return [
            '17 ke atas' => ['age_min=17', ['Dewasa', 'Genap17', 'Lansia']],
            'di bawah 17' => ['age_max=16', ['Balita', 'Besok17']],
            'balita 0-5' => ['age_min=0&age_max=5', ['Balita']],
            'usia sekolah 6-17' => ['age_min=6&age_max=17', ['Besok17', 'Genap17']],
            'lansia 60+' => ['age_min=60', ['Lansia']],
        ];
    }

    #[DataProvider('ageFilters')]
    public function test_age_filter_counts_whole_years_and_includes_todays_birthday(string $query, array $expected): void
    {
        $this->seedAges();

        $this->assertSame($expected, $this->names($this->staff, $query));
    }

    public function test_age_filter_paginates_in_name_order_with_the_matching_total(): void
    {
        foreach (['Eka', 'Ani', 'Dedi', 'Budi', 'Cici'] as $name) {
            $this->citizen($name, ['date_of_birth' => '1990-01-01']);
        }
        $this->citizen('Anak', ['date_of_birth' => '2020-01-01']);

        $first = $this->actingAs($this->staff)->getJson('/api/citizens?age_min=17&per_page=2&page=1')->assertOk();
        $last = $this->actingAs($this->staff)->getJson('/api/citizens?age_min=17&per_page=2&page=3')->assertOk();

        $this->assertSame(['Ani', 'Budi'], collect($first->json('data'))->pluck('name')->all());
        $this->assertSame(5, $first->json('total'));
        $this->assertSame(3, $first->json('meta.last_page'));
        $this->assertSame(['Eka'], collect($last->json('data'))->pluck('name')->all());
    }

    public function test_attribute_filters(): void
    {
        $occupation = Occupation::factory()->create(['village_id' => $this->village->id]);
        $family = Family::factory()->create(['village_id' => $this->village->id, 'rt_id' => $this->rtOne->id]);

        $this->citizen('Kepala', ['gender' => 'L', 'family_id' => $family->id, 'family_role' => 'kepala_keluarga', 'domicile_status' => 'menetap', 'marital_status' => 'kawin', 'last_education' => 'sma', 'occupation_id' => $occupation->id]);
        $this->citizen('Istri', ['gender' => 'P', 'family_id' => $family->id, 'family_role' => 'istri', 'domicile_status' => 'tki', 'marital_status' => 'kawin', 'last_education' => 's1']);
        $this->citizen('Tanpa KK', ['gender' => 'P', 'domicile_status' => 'merantau_luar_negeri', 'marital_status' => 'belum_kawin', 'last_education' => 'sd']);
        $this->citizen('Pindah', ['gender' => 'L', 'is_active' => false, 'domicile_status' => 'menetap', 'marital_status' => 'belum_kawin', 'last_education' => 'sd']);

        $this->assertSame(['Kepala', 'Pindah'], $this->names($this->staff, 'gender=L'));
        $this->assertSame(['Kepala'], $this->names($this->staff, 'family_head=1'));
        $this->assertSame(['Istri'], $this->names($this->staff, 'family_head=0'));
        $this->assertSame(['Istri'], $this->names($this->staff, 'domicile_status=tki'));
        $this->assertSame(['Istri', 'Kepala', 'Tanpa KK'], $this->names($this->staff, 'is_active=1'));
        $this->assertSame(['Pindah'], $this->names($this->staff, 'is_active=0'));
        $this->assertSame(['Istri', 'Kepala'], $this->names($this->staff, 'marital_status=kawin'));
        $this->assertSame(['Pindah', 'Tanpa KK'], $this->names($this->staff, 'last_education=sd'));
        $this->assertSame(['Kepala'], $this->names($this->staff, 'occupation_id='.$occupation->id));
        $this->assertSame(['Pindah', 'Tanpa KK'], $this->names($this->staff, 'has_family=0'));
        $this->assertSame(['Tanpa KK'], $this->names($this->staff, 'has_family=0&is_active=1&gender=P'));
    }

    public function test_filters_combine_with_age(): void
    {
        $this->citizen('Pria Dewasa', ['gender' => 'L', 'date_of_birth' => '1990-01-01']);
        $this->citizen('Wanita Dewasa', ['gender' => 'P', 'date_of_birth' => '1990-01-01']);
        $this->citizen('Pria Anak', ['gender' => 'L', 'date_of_birth' => '2015-01-01']);
        $this->citizen('Pria Nonaktif', ['gender' => 'L', 'date_of_birth' => '1990-01-01', 'is_active' => false]);

        $this->assertSame(['Pria Dewasa'], $this->names($this->staff, 'age_min=17&gender=L&is_active=1'));
    }

    public function test_health_condition_filter_reads_the_encrypted_conditions(): void
    {
        $netra = HealthCondition::factory()->create(['village_id' => $this->village->id, 'category' => 'disabilitas']);
        $asma = HealthCondition::factory()->create(['village_id' => $this->village->id, 'category' => 'penyakit']);

        $this->citizen('Netra', ['health_condition_ids' => [$netra->id], 'date_of_birth' => '1950-01-01']);
        $this->citizen('Netra Asma', ['health_condition_ids' => [$netra->id, $asma->id], 'date_of_birth' => '2000-01-01']);
        $this->citizen('Sehat', ['date_of_birth' => '1950-01-01']);
        $this->citizen('Netra RT Dua', ['health_condition_ids' => [$netra->id]], $this->rtTwo);

        $this->assertSame(['Netra', 'Netra Asma', 'Netra RT Dua'], $this->names($this->staff, 'health_condition=any'));
        $this->assertSame(['Sehat'], $this->names($this->staff, 'health_condition=none'));
        $this->assertSame(['Netra Asma'], $this->names($this->staff, 'health_condition='.$asma->id));
        // Satu kali pindai untuk umur dan kondisi.
        $this->assertSame(['Netra'], $this->names($this->staff, 'health_condition='.$netra->id.'&age_min=60'));

        // RT hanya menemukan warga di RT-nya.
        $rt = User::factory()->create(['role' => 'rt', 'village_id' => $this->village->id]);
        Official::factory()->forUser($rt)->position('rt')->create([
            'citizen_id' => Citizen::query()->where('name', 'Sehat')->value('id'),
            'rt_id' => $this->rtOne->id,
        ]);
        $this->assertSame(['Netra', 'Netra Asma'], $this->names($rt->fresh(), 'health_condition='.$netra->id));

        $list = $this->actingAs($this->staff)->getJson('/api/citizens?health_condition='.$asma->id)->assertOk();
        $this->assertSame([$netra->id, $asma->id], $list->json('data.0.health_condition_ids'));
        $this->assertCount(2, $list->json('data.0.health_conditions'));
    }

    public function test_rt_officer_filters_only_within_their_own_rt(): void
    {
        $this->seedAges();
        $this->citizen('Tetangga', ['date_of_birth' => '1980-01-01', 'gender' => 'L'], $this->rtTwo);

        $rt = User::factory()->create(['role' => 'rt', 'village_id' => $this->village->id]);
        Official::factory()->forUser($rt)->position('rt')->create([
            'citizen_id' => Citizen::query()->where('name', 'Dewasa')->value('id'),
            'rt_id' => $this->rtOne->id,
        ]);

        $this->assertSame(['Dewasa', 'Genap17', 'Lansia'], $this->names($rt->fresh(), 'age_min=17'));
        $this->assertSame([], $this->names($rt->fresh(), 'age_min=17&rt_id='.$this->rtTwo->id));
    }

    public static function invalidFilters(): array
    {
        return [
            'age_max < age_min' => ['age_min=18&age_max=5', 'age_max'],
            'umur negatif' => ['age_min=-1', 'age_min'],
            'gender' => ['gender=X', 'gender'],
            'domisili' => ['domicile_status=luar_angkasa', 'domicile_status'],
            'family_head' => ['family_head=ya', 'family_head'],
            'perkawinan' => ['marital_status=pacaran', 'marital_status'],
            'pendidikan' => ['last_education=tk', 'last_education'],
            'disabilitas/penyakit' => ['health_condition=semua', 'health_condition'],
        ];
    }

    #[DataProvider('invalidFilters')]
    public function test_invalid_filters_are_rejected(string $query, string $field): void
    {
        $this->actingAs($this->staff)
            ->getJson('/api/citizens?'.$query)
            ->assertUnprocessable()
            ->assertJsonValidationErrors([$field]);
    }

    /** Umur per 2026-12-09. Semua di RT satu. */
    private function seedAges(): void
    {
        $this->citizen('Balita', ['date_of_birth' => '2023-06-01']);   // 3
        $this->citizen('Besok17', ['date_of_birth' => '2009-12-10']);  // 16, besok 17
        $this->citizen('Genap17', ['date_of_birth' => '2009-12-09']);  // 17 hari ini
        $this->citizen('Dewasa', ['date_of_birth' => '1990-05-05']);   // 36
        $this->citizen('Lansia', ['date_of_birth' => '1960-01-01']);   // 66
    }

    private function citizen(string $name, array $attributes = [], ?Rt $rt = null): Citizen
    {
        return Citizen::factory()->create([
            'village_id' => $this->village->id,
            'rt_id' => ($rt ?? $this->rtOne)->id,
            'name' => $name,
            ...$attributes,
        ]);
    }

    /** @return list<string> */
    private function names(User $user, string $query): array
    {
        return collect($this->actingAs($user)->getJson('/api/citizens?per_page=100&'.$query)->assertOk()->json('data'))
            ->pluck('name')
            ->sort()
            ->values()
            ->all();
    }
}
