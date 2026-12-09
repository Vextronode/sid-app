<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\Citizen;
use App\Models\Family;
use App\Models\Occupation;
use App\Models\Rt;
use App\Models\User;
use App\Models\Village;
use App\Support\AuditContext;
use App\Support\BlindIndex;
use Database\Seeders\Support\DemoData;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;

/**
 * Lima warga di setiap RT, dalam dua KK: KK pertama kepala keluarga, istri,
 * dan satu anak; KK kedua kepala keluarga dan istri. Setiap warga punya
 * akun dengan password demo.
 *
 * Username warga RT 001/RW 001 Dusun Patrol: demo_warga (kepala KK
 * pertama), demo_warga2 (istrinya), demo_warga3 (anaknya), demo_warga4
 * (kepala KK kedua), demo_warga5 (istrinya). Dusun lain memakai
 * warga.<dusun>.<n> dengan urutan yang sama, mis. warga.sucen.1.
 *
 * Selain itu ada RANDOM_CITIZENS warga tanpa akun dalam KK dengan susunan
 * acak (lajang, pasangan, keluarga dengan anak, ibu tunggal), tersebar acak
 * di semua RT, sebagai isi Data Penduduk dan statistik.
 */
class DemoCitizenSeeder extends Seeder
{
    public const DEMO_USERNAME = 'demo_warga';

    public const DEMO_SPOUSE_USERNAME = 'demo_warga2';

    public const DEMO_CHILD_USERNAME = 'demo_warga3';

    /** Warga tambahan tanpa akun, di luar lima warga berakun per RT. */
    public const RANDOM_CITIZENS = 200;

    /**
     * Anggota tiap KK dalam satu RT, berurutan sesuai nomor akun warga.
     *
     * @var list<list<string>>
     */
    public const FAMILY_LAYOUTS = [
        ['kepala_keluarga', 'istri', 'anak'],
        ['kepala_keluarga', 'istri'],
    ];

    /** Pekerjaan khas desa, di luar tiga pekerjaan bawaan OccupationService. */
    public const OCCUPATIONS = [
        'Petani',
        'Nelayan',
        'Pedagang',
        'Buruh harian lepas',
        'Wiraswasta',
        'Karyawan swasta',
        'Guru',
        'Peternak',
        'Perangkat desa',
    ];

    private const ADULT_JOBS = [
        'Petani', 'Petani', 'Petani', 'Nelayan', 'Nelayan', 'Pedagang',
        'Buruh harian lepas', 'Buruh harian lepas', 'Wiraswasta', 'Karyawan swasta', 'Guru', 'Peternak',
    ];

    private const BIRTH_PLACES = ['Pangandaran', 'Pangandaran', 'Pangandaran', 'Pangandaran', 'Ciamis', 'Tasikmalaya', 'Banjar', 'Bandung'];

    private const ADULT_EDUCATION = ['sd', 'sd', 'smp', 'smp', 'sma', 'sma', 'sma', 'diploma', 's1'];

    private const BLOOD_TYPES = ['A', 'B', 'AB', 'O', 'O', 'tidak_tahu'];

    /** Ukuran KK warga acak (diambil acak, dibatasi sisa kuota). */
    private const RANDOM_FAMILY_SIZES = [1, 2, 3, 3, 4, 4, 4, 5, 5, 6];

    private Village $village;

    /** @var array<string, int> nama pekerjaan => id */
    private array $occupations = [];

    private string $passwordHash;

    private int $sequence = 0;

    private int $familyNumber = 0;

    /**
     * Data demo tidak masuk Log Aktivitas: audit dibisukan lewat
     * AuditContext, event `saving` model tetap berjalan.
     */
    public function run(): void
    {
        app(AuditContext::class)->muted(fn () => $this->seedDemoData());
    }

    /**
     * Username akun warga ke-$number (1-based) di dusun $hamletNumber.
     */
    public static function username(int $hamletNumber, int $number): string
    {
        if ($hamletNumber === 1) {
            return $number === 1 ? self::DEMO_USERNAME : self::DEMO_USERNAME.$number;
        }

        return sprintf('warga.%s.%d', strtolower(DemoData::HAMLETS[$hamletNumber]), $number);
    }

    private function seedDemoData(): void
    {
        DemoData::start(1001);

        $this->village = Village::query()->where('code', DemoData::VILLAGE_CODE)->firstOrFail();
        $this->seedOccupations();
        // Satu kali bcrypt untuk semua akun warga; hasil hash dipakai ulang.
        $this->passwordHash = Hash::make(DemoData::DEMO_PASSWORD);

        $rts = Rt::query()->with('rw.hamlet')->where('village_id', $this->village->id)->orderBy('id')->get();

        foreach ($rts as $rt) {
            $hamletNumber = (int) substr($rt->rw->hamlet->code, -2);
            $accountNumber = 0;

            foreach (self::FAMILY_LAYOUTS as $roles) {
                $members = $this->seedFamily($rt, $roles);

                foreach ($members as $citizen) {
                    $this->seedAccount(self::username($hamletNumber, ++$accountNumber), $citizen);
                }
            }
        }

        $remaining = self::RANDOM_CITIZENS;
        while ($remaining > 0) {
            $size = min(DemoData::pick(self::RANDOM_FAMILY_SIZES), $remaining);
            $this->seedRandomFamily($rts[mt_rand(0, $rts->count() - 1)], $size);
            $remaining -= $size;
        }
    }

    private function seedOccupations(): void
    {
        $sortOrder = Occupation::query()->where('village_id', $this->village->id)->max('sort_order') ?? 0;

        foreach (self::OCCUPATIONS as $name) {
            Occupation::query()->firstOrCreate(
                ['village_id' => $this->village->id, 'name' => $name],
                ['is_active' => true, 'sort_order' => ++$sortOrder],
            );
        }

        $this->occupations = Occupation::query()
            ->where('village_id', $this->village->id)
            ->pluck('id', 'name')
            ->all();
    }

    /**
     * Satu KK berisi anggota sesuai $roles. KK dengan anak dikepalai
     * pasangan yang lebih tua, dengan anak yang sudah cukup umur untuk
     * punya akun sendiri.
     *
     * @param  list<string>  $roles
     * @return list<Citizen> anggota KK sesuai urutan $roles
     */
    private function seedFamily(Rt $rt, array $roles): array
    {
        $withGrownChild = in_array('anak', $roles, true);
        $base = $this->createFamily($rt);

        $head = null;
        $wife = null;
        $members = [];

        foreach ($roles as $role) {
            $members[] = match ($role) {
                'kepala_keluarga' => $head = $this->seedCitizen($base + [
                    'gender' => 'L',
                    'date_of_birth' => $withGrownChild ? DemoData::birthDate(42, 58) : DemoData::birthDate(25, 45),
                    'family_role' => 'kepala_keluarga',
                    'marital_status' => 'kawin',
                ]),
                'istri' => $wife = $this->seedCitizen($base + [
                    'gender' => 'P',
                    'date_of_birth' => $this->shiftYears($head->date_of_birth->toDateString(), mt_rand(0, 4)),
                    'family_role' => 'istri',
                    'marital_status' => 'kawin',
                ]),
                'anak' => $this->seedCitizen($base + [
                    'gender' => DemoData::pick(['L', 'P']),
                    // Cukup umur untuk punya akun sendiri.
                    'date_of_birth' => DemoData::birthDate(17, max(17, min($wife->date_of_birth->age - 20, 25))),
                    'family_role' => 'anak',
                    'marital_status' => 'belum_kawin',
                    'father_id' => $head->id,
                    'mother_id' => $wife->id,
                    'father_name_text' => $head->name,
                    'mother_name_text' => $wife->name,
                ]),
            };
        }

        return $members;
    }

    /**
     * KK warga tanpa akun dengan susunan acak: KK satu orang (lajang muda
     * atau lansia yang ditinggal pasangan), atau kepala keluarga dengan
     * pasangan dan anak; sebagian kecil dikepalai ibu tunggal.
     */
    private function seedRandomFamily(Rt $rt, int $size): void
    {
        $base = $this->createFamily($rt);

        if ($size === 1) {
            $young = mt_rand(0, 1) === 1;
            $this->seedCitizen($base + [
                'gender' => DemoData::pick(['L', 'P']),
                'date_of_birth' => $young ? DemoData::birthDate(21, 35) : DemoData::birthDate(60, 78),
                'family_role' => 'kepala_keluarga',
                'marital_status' => $young ? 'belum_kawin' : 'cerai_mati',
            ]);

            return;
        }

        $singleMother = mt_rand(1, 10) === 1;
        $head = $this->seedCitizen($base + [
            'gender' => $singleMother ? 'P' : 'L',
            'date_of_birth' => DemoData::birthDate(30, 62),
            'family_role' => 'kepala_keluarga',
            'marital_status' => $singleMother ? 'cerai_mati' : 'kawin',
        ]);

        $father = $singleMother ? null : $head;
        $mother = $singleMother
            ? $head
            : $this->seedCitizen($base + [
                'gender' => 'P',
                'date_of_birth' => $this->shiftYears($head->date_of_birth->toDateString(), mt_rand(0, 7)),
                'family_role' => 'istri',
                'marital_status' => 'kawin',
            ]);

        $childCount = $size - ($singleMother ? 1 : 2);
        $motherAge = $mother->date_of_birth->age;
        for ($i = 0; $i < $childCount; $i++) {
            $this->seedCitizen($base + [
                'gender' => DemoData::pick(['L', 'P']),
                'date_of_birth' => DemoData::birthDate(0, max(0, min($motherAge - 20, 28))),
                'family_role' => 'anak',
                'marital_status' => 'belum_kawin',
                'father_id' => $father?->id,
                'mother_id' => $mother->id,
                'father_name_text' => $father?->name,
                'mother_name_text' => $mother->name,
            ]);
        }
    }

    /**
     * Membuat KK baru di $rt dan mengembalikan atribut dasar anggotanya.
     *
     * @return array{family_id: string, rt_id: mixed, hamlet_id: mixed, address: string}
     */
    private function createFamily(Rt $rt): array
    {
        $this->familyNumber++;
        $address = sprintf(
            'Dusun %s RT %s/RW %s, Desa Cibenda',
            $rt->rw->hamlet->name,
            $rt->number,
            $rt->rw->number,
        );

        $noKk = sprintf('%s%s%04d', DemoData::DISTRICT_CODE, '150118', $this->familyNumber);
        $family = Family::query()->updateOrCreate(
            ['no_kk_hash' => app(BlindIndex::class)->noKk($noKk)],
            [
                'village_id' => $this->village->id,
                'no_kk' => $noKk,
                'family_address' => $address,
                'family_status' => 'aktif',
                'rt_id' => $rt->id,
                'rw_id' => $rt->rw_id,
                'hamlet_id' => $rt->rw->hamlet_id,
            ],
        );

        return [
            'family_id' => $family->id,
            'rt_id' => $rt->id,
            'hamlet_id' => $rt->rw->hamlet_id,
            'address' => $address,
        ];
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function seedCitizen(array $attributes): Citizen
    {
        $this->sequence++;
        $gender = $attributes['gender'];
        $nik = DemoData::nik($gender, $attributes['date_of_birth'], $this->sequence);
        $age = now()->diffInYears($attributes['date_of_birth'], true);
        // DemoDataSeeder mematikan event model, jadi blind index NIK (lengkap
        // dan prefix) diisi di sini, bukan oleh hook `saving` Citizen.
        $indexes = Citizen::nikIndexes($nik);

        return Citizen::query()->updateOrCreate(
            ['nik_hash' => $indexes['nik_hash']],
            [
                'village_id' => $this->village->id,
                'nik' => $nik,
                'name' => DemoData::uniqueName($gender),
                'place_of_birth' => DemoData::pick(self::BIRTH_PLACES),
                'blood_type' => DemoData::pick(self::BLOOD_TYPES),
                'occupation_id' => $this->occupations[$this->occupationFor((int) $age, $gender, $attributes['family_role'])] ?? null,
                'religion' => mt_rand(1, 50) === 1 ? 'kristen' : 'islam',
                'last_education' => $this->educationFor((int) $age),
                'domicile_status' => 'menetap',
                'current_domicile' => $attributes['address'],
                'residency_type' => mt_rand(1, 10) === 1 ? 'pendatang' : 'lokal',
                // Kolom terenkripsi tanpa default di database; DemoDataSeeder
                // mematikan event model, jadi hook `saving` tidak mengisinya.
                'has_disorder' => false,
                'data_source' => 'manual_input_desa',
                'is_active' => true,
            ] + $indexes + $attributes,
        );
    }

    private function occupationFor(int $age, string $gender, string $role): string
    {
        return match (true) {
            $age < 6 => 'Tidak bekerja',
            $age < 23 => 'Pelajar/Mahasiswa',
            $age >= 68 => 'Tidak bekerja',
            $gender === 'P' && $role === 'istri' && mt_rand(1, 10) <= 7 => 'Ibu rumah tangga',
            default => DemoData::pick(self::ADULT_JOBS),
        };
    }

    private function educationFor(int $age): string
    {
        return match (true) {
            $age < 7 => 'tidak_sekolah',
            $age < 13 => 'sd',
            $age < 16 => 'smp',
            $age < 19 => 'sma',
            default => DemoData::pick(self::ADULT_EDUCATION),
        };
    }

    private function shiftYears(string $date, int $years): string
    {
        return Carbon::parse($date)->addYears($years)->min(now()->subYears(20))->toDateString();
    }

    private function seedAccount(string $username, Citizen $citizen): void
    {
        User::query()->updateOrCreate(
            ['username' => $username],
            [
                'village_id' => $this->village->id,
                'citizen_id' => $citizen->id,
                'name' => $citizen->name,
                'role' => UserRole::Warga->value,
                'email' => null,
                'email_verified_at' => now(),
                'password' => $this->passwordHash,
                'must_change_password' => false,
                'is_active' => true,
            ],
        );
    }
}
