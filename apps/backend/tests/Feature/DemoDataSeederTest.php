<?php

namespace Tests\Feature;

use App\Models\Citizen;
use App\Models\Family;
use App\Models\Hamlet;
use App\Models\News;
use App\Models\Official;
use App\Models\Rt;
use App\Models\Rw;
use App\Models\User;
use App\Models\Village;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\Support\DemoData;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * Seeder demo Desa Cibenda: perangkat desa asli dengan foto, 5 dusun dengan
 * satu RW dan satu RT, 5 warga berakun per RT dalam dua KK, 200 warga acak
 * tanpa akun, dan 10 berita.
 */
class DemoDataSeederTest extends TestCase
{
    use RefreshDatabase;

    private const VILLAGE_POSITIONS = [
        'kepala_desa', 'sekretaris_desa', 'kasi_pelayanan', 'kasi_kesejahteraan', 'kasi_pemerintahan',
        'kaur_perencanaan', 'kaur_keuangan', 'kaur_tu_umum', 'staf_siskeudes', 'staf_sipades',
    ];

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
        $this->seed(DatabaseSeeder::class);
    }

    #[Test]
    public function it_seeds_the_village_profile_and_region_structure(): void
    {
        $village = Village::query()->sole();

        $this->assertSame('Dede Rusliana', $village->head_name);
        $this->assertStringStartsWith('Optimalisasi pemberdayaan', $village->vision);
        $this->assertCount(5, explode("\n", $village->mission));
        $this->assertNotEmpty($village->history);

        $this->assertSame(
            ['Patrol', 'Sinargalih', 'Cibenda', 'Budiasih', 'Sucen'],
            Hamlet::query()->orderBy('code')->pluck('name')->all(),
        );
        // Satu RW per dusun, nomornya urut se-desa; satu RT (001) per RW.
        $this->assertSame(['001', '002', '003', '004', '005'], Rw::query()->orderBy('number')->pluck('number')->all());
        $this->assertSame(5, Rw::query()->distinct()->count('hamlet_id'));
        $this->assertSame(['001'], Rt::query()->distinct()->pluck('number')->all());
        $this->assertSame(5, Rt::query()->count());
    }

    #[Test]
    public function village_officials_and_hamlet_heads_have_photos(): void
    {
        $officials = Official::query()
            ->whereIn('position', [...self::VILLAGE_POSITIONS, 'kadus'])
            ->get();

        $this->assertCount(15, $officials);
        foreach ($officials as $official) {
            $this->assertNotNull($official->photo_img);
            Storage::disk('public')->assertExists($official->photo_img);
        }

        $this->assertSame(5, $officials->where('position', 'kadus')->pluck('hamlet_id')->unique()->count());
    }

    #[Test]
    public function every_rt_and_rw_has_one_chair_with_an_account_and_no_photo(): void
    {
        foreach (['rt' => 5, 'rw' => 5] as $position => $expected) {
            $chairs = Official::query()->where('position', $position)->get();

            $this->assertCount($expected, $chairs);
            $this->assertSame($expected, $chairs->pluck("{$position}_id")->unique()->count());
            $this->assertTrue($chairs->every(fn (Official $official) => $official->photo_img === null));
            $this->assertTrue($chairs->every(fn (Official $official) => $official->user_id !== null));
        }
    }

    #[Test]
    public function every_rt_has_five_citizens_with_accounts_in_two_families(): void
    {
        $accounts = User::query()->where('role', 'warga')->with('citizen')->get();

        $this->assertCount(25, $accounts);
        $this->assertSame(5, User::query()->where('username', 'like', 'warga.sucen.%')->count());

        foreach (Rt::query()->pluck('id') as $rtId) {
            $layouts = $accounts
                ->filter(fn (User $user) => $user->citizen->rt_id === $rtId)
                ->groupBy(fn (User $user) => $user->citizen->family_id)
                ->map(fn ($users) => $users->map(fn (User $user) => $user->citizen->family_role->value)->sort()->values()->all())
                ->sortBy(fn (array $roles) => -count($roles))
                ->values()
                ->all();

            $this->assertSame([['anak', 'istri', 'kepala_keluarga'], ['istri', 'kepala_keluarga']], $layouts);
        }
    }

    #[Test]
    public function it_seeds_two_hundred_more_citizens_without_accounts(): void
    {
        $citizens = Citizen::query()->whereNotNull('family_id')->get();

        $this->assertCount(225, $citizens);
        $this->assertSame(0, Official::query()->whereIn('citizen_id', $citizens->pluck('id'))->count());
        $this->assertSame(200, $citizens->pluck('id')->diff(User::query()->pluck('citizen_id'))->count());
        $this->assertSame(
            Family::query()->count(),
            $citizens->where('family_role.value', 'kepala_keluarga')->count(),
        );
    }

    #[Test]
    public function it_seeds_ten_published_news_with_thumbnail_and_categories(): void
    {
        $news = News::query()->with('categories')->get();

        $this->assertCount(10, $news);
        foreach ($news as $item) {
            $this->assertTrue($item->is_published);
            Storage::disk('public')->assertExists($item->thumbnail);
            $this->assertContains($item->categories->count(), [1, 2]);
        }
    }

    #[Test]
    public function the_demo_accounts_log_in_with_the_demo_password(): void
    {
        $expectedRoles = [
            'demo_admin' => 'staf_sid',
            'demo_warga' => 'warga',
            'demo_warga2' => 'warga',
            'demo_warga3' => 'warga',
            'demo_warga4' => 'warga',
            'demo_warga5' => 'warga',
            'demo_kadus' => 'kadus',
            'demo_rw' => 'rw',
            'demo_rt' => 'rt',
        ];

        foreach ($expectedRoles as $username => $role) {
            $user = User::query()->where('username', $username)->sole();
            $this->assertSame($role, $user->role);
            $this->assertTrue(Hash::check(DemoData::DEMO_PASSWORD, $user->password));
        }

        $this->assertSame(0, User::query()->whereIn('username', ['demo_kasi', 'demo_kaur', 'demo_kades', 'demo_sekdes'])->count());

        // Istri dan anak kepala keluarga demo satu KK dengan demo_warga.
        $family = fn (string $username) => User::query()->where('username', $username)->sole()->citizen;
        $this->assertSame($family('demo_warga')->family_id, $family('demo_warga2')->family_id);
        $this->assertSame($family('demo_warga')->family_id, $family('demo_warga3')->family_id);
        $this->assertSame('istri', $family('demo_warga2')->family_role->value);
        $this->assertSame('anak', $family('demo_warga3')->family_role->value);
        // demo_warga4 dan demo_warga5: KK kedua (suami-istri) di RT yang sama.
        $this->assertSame($family('demo_warga4')->family_id, $family('demo_warga5')->family_id);
        $this->assertNotSame($family('demo_warga')->family_id, $family('demo_warga4')->family_id);
        $this->assertSame($family('demo_warga')->rt_id, $family('demo_warga4')->rt_id);

        $kadus = Official::query()->where('user_id', User::query()->where('username', 'demo_kadus')->value('id'))->sole();
        $this->assertSame('Aditulloh', $kadus->citizen()->value('name'));
        $this->assertSame('Patrol', Hamlet::query()->whereKey($kadus->hamlet_id)->value('name'));
    }

    #[Test]
    public function seeding_again_does_not_duplicate_data(): void
    {
        $counts = fn () => [
            Citizen::query()->count(),
            Family::query()->count(),
            User::query()->count(),
            Official::query()->count(),
            News::query()->count(),
        ];

        $before = $counts();
        $this->seed(DatabaseSeeder::class);

        $this->assertSame($before, $counts());
    }

    /**
     * DatabaseSeeder memakai WithoutModelEvents, jadi hook `saving` Citizen
     * tidak jalan: seeder sendiri yang harus mengisi semua blind index NIK,
     * termasuk prefix untuk pencarian sebagian.
     */
    #[Test]
    public function seeded_citizens_have_every_nik_blind_index_and_can_be_found_by_prefix(): void
    {
        $citizens = Citizen::query()->get(['id', 'nik', 'nik_hash', 'nik_prefix6_hash', 'nik_prefix12_hash']);
        $this->assertNotEmpty($citizens);

        foreach ($citizens as $citizen) {
            $this->assertSame(
                Citizen::nikIndexes($citizen->nik),
                $citizen->only(['nik_hash', 'nik_prefix6_hash', 'nik_prefix12_hash']),
                "Blind index warga {$citizen->id} tidak lengkap.",
            );
        }

        $admin = User::query()->where('username', 'demo_admin')->firstOrFail();
        $target = $citizens->first();

        $this->actingAs($admin)
            ->getJson('/api/citizens?per_page=1&search='.DemoData::DISTRICT_CODE)
            ->assertOk()
            ->assertJsonPath('meta.total', $citizens->count());

        $found = $this->actingAs($admin)
            ->getJson('/api/citizens?per_page=100&search='.substr($target->nik, 0, 12))
            ->assertOk()
            ->json('data.*.id');
        $this->assertContains($target->id, $found);
    }
}
