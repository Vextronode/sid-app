<?php

namespace Tests\Feature;

use App\Http\Requests\IndexCitizenRequest;
use App\Models\Citizen;
use App\Models\Official;
use App\Models\Rt;
use App\Models\Rw;
use App\Models\User;
use App\Models\Village;
use App\Support\BlindIndex;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Spatie\Activitylog\Models\Activity;
use Tests\TestCase;

/**
 * Pencarian NIK sebagian di Data Penduduk lewat blind index prefix:
 * 6 digit kode kecamatan, 12-15 digit awal, atau NIK lengkap.
 */
class CitizenNikPrefixSearchTest extends TestCase
{
    use RefreshDatabase;

    /** Kecamatan 320701, lahir 15-01-1990. */
    private const ANI = '3207011501900001';

    /** Kecamatan dan tanggal lahir sama dengan Ani; digit ke-13 berbeda. */
    private const BUDI = '3207011501901002';

    /** Kecamatan sama, tanggal lahir lain. Tinggal di RT lain. */
    private const CITRA = '3207012002850003';

    /** Kecamatan lain. */
    private const DODI = '3207020101900004';

    private Village $village;

    private Rt $rtOne;

    private Rt $rtTwo;

    private User $staff;

    protected function setUp(): void
    {
        parent::setUp();

        $this->village = Village::factory()->create();
        $rw = Rw::factory()->create(['village_id' => $this->village->id]);
        $this->rtOne = Rt::factory()->create(['rw_id' => $rw->id, 'village_id' => $this->village->id]);
        $this->rtTwo = Rt::factory()->create(['rw_id' => $rw->id, 'village_id' => $this->village->id]);
        $this->staff = User::factory()->create(['role' => 'staf_sid', 'village_id' => $this->village->id]);
    }

    public static function searches(): array
    {
        return [
            '6 digit kode kecamatan' => ['320701', ['Ani', 'Budi', 'Citra']],
            '12 digit' => ['320701150190', ['Ani', 'Budi']],
            '13 digit' => ['3207011501900', ['Ani']],
            '15 digit' => ['320701150190100', ['Budi']],
            '16 digit' => [self::CITRA, ['Citra']],
            'kecamatan lain' => ['320702', ['Dodi']],
            'tidak ada' => ['320799', []],
        ];
    }

    #[DataProvider('searches')]
    public function test_nik_search_returns_the_matching_citizens(string $search, array $expected): void
    {
        $this->seedCitizens();

        $this->assertSame($expected, $this->names($this->staff, $search));
    }

    public static function rejectedSearches(): array
    {
        return [
            '3 digit' => ['320', IndexCitizenRequest::NIK_TOO_SHORT],
            '9 digit' => ['320701150', IndexCitizenRequest::NIK_PREFIX_LENGTH],
            '11 digit' => ['32070115019', IndexCitizenRequest::NIK_PREFIX_LENGTH],
            '17 digit' => ['32070115019000011', IndexCitizenRequest::NIK_TOO_LONG],
        ];
    }

    #[DataProvider('rejectedSearches')]
    public function test_unsupported_nik_lengths_are_rejected_with_a_message(string $search, string $message): void
    {
        $this->actingAs($this->staff)
            ->getJson('/api/citizens?search='.$search)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['search' => $message]);
    }

    public function test_name_search_is_unchanged(): void
    {
        $this->seedCitizens();

        $this->assertSame(['Budi'], $this->names($this->staff, 'bud'));
        $this->assertSame(['Citra'], $this->names($this->staff, 'TRA'));
    }

    public function test_rt_officer_only_finds_citizens_in_their_own_rt(): void
    {
        $this->seedCitizens();
        $rt = User::factory()->create(['role' => 'rt', 'village_id' => $this->village->id]);
        Official::factory()->forUser($rt)->position('rt')->create([
            'citizen_id' => Citizen::query()->whereNik(self::ANI)->value('id'),
            'rt_id' => $this->rtOne->id,
        ]);

        $this->assertSame(['Ani', 'Budi'], $this->names($rt->fresh(), '320701'));
        $this->assertSame([], $this->names($rt->fresh(), self::CITRA));
    }

    public function test_truncated_prefix_false_positives_are_filtered_after_decryption(): void
    {
        $this->usePrefixBits(4);
        $this->seedCitizens();

        // Kode kecamatan lain yang index-nya (4 bit) bertabrakan dengan 320701.
        $index = app(BlindIndex::class);
        $target = $index->nikPrefix('320701', 6);
        $collision = collect(range(320710, 329999))->map(fn (int $code) => (string) $code)
            ->first(fn (string $code) => $index->nikPrefix($code, 6) === $target);
        $this->assertNotNull($collision);
        $eko = Citizen::factory()->create(['village_id' => $this->village->id, 'rt_id' => $this->rtOne->id, 'name' => 'Eko', 'nik' => $collision.'0101900005']);
        $this->assertSame(Citizen::query()->whereNik(self::ANI)->value('nik_prefix6_hash'), $eko->nik_prefix6_hash);
        $this->assertSame(1, strlen($eko->nik_prefix6_hash));

        $this->assertSame(['Ani', 'Budi', 'Citra'], $this->names($this->staff, '320701'));
        $this->assertSame(['Ani', 'Budi'], $this->names($this->staff, '320701150190'));
        $this->assertSame(['Eko'], $this->names($this->staff, $collision));
    }

    public function test_prefix_indexes_are_filled_on_save_and_kept_out_of_the_audit_log(): void
    {
        $citizen = Citizen::factory()->create(['village_id' => $this->village->id, 'nik' => self::ANI]);

        $this->assertSame($this->prefixHash(self::ANI, 6), $citizen->nik_prefix6_hash);
        $this->assertSame($this->prefixHash(self::ANI, 12), $citizen->nik_prefix12_hash);

        $logs = Activity::query()->where('subject_id', $citizen->id)->get();
        $this->assertTrue($logs->contains('event', 'created'));
        $properties = (string) json_encode($logs->pluck('properties'));
        $this->assertStringNotContainsString('nik_prefix', $properties);
        $this->assertStringNotContainsString('nik_hash', $properties);
    }

    public function test_rehash_fills_prefix_indexes_of_existing_citizens(): void
    {
        $this->seedCitizens();
        DB::table('citizens')->update(['nik_prefix6_hash' => null, 'nik_prefix12_hash' => null]);
        $this->assertSame([], $this->names($this->staff, '320701'));

        $this->artisan('blind-index:rehash', ['--force' => true])->assertExitCode(0);

        $this->assertSame($this->prefixHash(self::CITRA, 6), Citizen::query()->whereNik(self::CITRA)->value('nik_prefix6_hash'));
        $this->assertSame($this->prefixHash(self::CITRA, 12), Citizen::query()->whereNik(self::CITRA)->value('nik_prefix12_hash'));
        $this->assertSame(['Ani', 'Budi', 'Citra'], $this->names($this->staff, '320701'));
    }

    public function test_rehash_follows_a_changed_prefix_length(): void
    {
        $this->seedCitizens();
        $this->usePrefixBits(16);

        $this->artisan('blind-index:rehash', ['--force' => true])->assertExitCode(0);

        $this->assertSame(4, strlen(Citizen::query()->whereNik(self::ANI)->value('nik_prefix6_hash')));
        $this->assertSame(['Ani', 'Budi', 'Citra'], $this->names($this->staff, '320701'));
    }

    private function seedCitizens(): void
    {
        foreach ([
            'Ani' => [self::ANI, $this->rtOne],
            'Budi' => [self::BUDI, $this->rtOne],
            'Citra' => [self::CITRA, $this->rtTwo],
            'Dodi' => [self::DODI, $this->rtOne],
        ] as $name => [$nik, $rt]) {
            Citizen::factory()->create(['village_id' => $this->village->id, 'rt_id' => $rt->id, 'name' => $name, 'nik' => $nik]);
        }
    }

    /** @return list<string> */
    private function names(User $user, string $search): array
    {
        return collect($this->actingAs($user)->getJson('/api/citizens?search='.$search)->assertOk()->json('data'))
            ->pluck('name')
            ->sort()
            ->values()
            ->all();
    }

    private function usePrefixBits(int $bits): void
    {
        config(['blind_index.prefix_bits' => $bits]);
        $this->app->forgetInstance(BlindIndex::class);
    }

    private function prefixHash(string $nik, int $length): string
    {
        return app(BlindIndex::class)->nikPrefix($nik, $length);
    }
}
