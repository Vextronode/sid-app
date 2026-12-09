<?php

namespace App\Repositories;

use App\Enums\FamilyRole;
use App\Models\Citizen;
use App\Support\BlindIndex;
use App\Support\PopulationScope;
use Illuminate\Contracts\Pagination\LengthAwarePaginator as LengthAwarePaginatorContract;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Pagination\Paginator;
use Illuminate\Support\Carbon;

class CitizenRepository
{
    public const DEFAULT_PER_PAGE = 20;

    public function __construct()
    {
        //
    }

    /**
     * Daftar warga satu desa, berpaginasi; pencarian dan filter
     * Dusun/RW/RT dijalankan di database. RW dan Dusun dibaca lewat RT
     * warga agar mengikuti hierarki wilayah. Pencarian berupa angka dicari
     * di NIK lewat blind index (whereNikMatches), teks lain di nama. $scope
     * (opsional) mempersempit ke wilayah pembaca (Data Penduduk RT/RW/Kadus)
     * dan diterapkan sebelum pencarian.
     *
     * Filter atribut (jenis kelamin, status KK, domisili, status aktif,
     * perkawinan, pendidikan, pekerjaan, kepemilikan KK) juga di database.
     * Filter umur dan disabilitas/penyakit tidak bisa: tanggal lahir dan
     * daftar kondisi tersimpan terenkripsi, jadi keduanya dicek di PHP atas
     * hasil filter lain (paginateDecrypted).
     *
     * @param  array<string, mixed>  $filters
     */
    public function paginateWithWilayah(string $villageId, array $filters = [], ?PopulationScope $scope = null): LengthAwarePaginatorContract
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $perPage = (int) ($filters['per_page'] ?? self::DEFAULT_PER_PAGE);

        $query = Citizen::query()
            ->where('village_id', $villageId)
            ->when($scope, fn ($query) => $scope->apply($query))
            ->when($search !== '', function ($query) use ($search) {
                if (ctype_digit($search)) {
                    return $this->whereNikMatches($query, $search);
                }

                return $query->whereRaw(
                    'LOWER(name) LIKE ?',
                    ['%'.addcslashes(mb_strtolower($search), '\\%_').'%'],
                );
            })
            ->when(! empty($filters['hamlet_id']), fn ($query) => $query->whereHas(
                'rt.rw',
                fn ($rwQuery) => $rwQuery->where('hamlet_id', $filters['hamlet_id']),
            ))
            ->when(! empty($filters['rw_id']), fn ($query) => $query->whereHas(
                'rt',
                fn ($rtQuery) => $rtQuery->where('rw_id', $filters['rw_id']),
            ))
            ->when(! empty($filters['rt_id']), fn ($query) => $query->where('rt_id', $filters['rt_id']))
            ->tap(fn ($query) => $this->applyAttributeFilters($query, $filters))
            ->orderBy('name')
            ->orderBy('id');

        // Dusun warga dibaca dari RW-nya (sama dengan filter hamlet_id di atas).
        $relations = ['rt', 'rw.hamlet', 'hamlet', 'village', 'occupation', 'family'];
        $ageMin = isset($filters['age_min']) ? (int) $filters['age_min'] : null;
        $ageMax = isset($filters['age_max']) ? (int) $filters['age_max'] : null;
        $health = isset($filters['health_condition']) && $filters['health_condition'] !== ''
            ? (string) $filters['health_condition']
            : null;

        if ($ageMin === null && $ageMax === null && $health === null) {
            return $query->with($relations)->paginate($perPage);
        }

        return $this->paginateDecrypted($query, $ageMin, $ageMax, $health, $perPage, $relations);
    }

    /**
     * Filter berbasis kolom tak terenkripsi. Filter boolean memakai
     * array_key_exists karena nilai 0/false juga berarti sesuatu
     * (mis. family_head=0 = anggota keluarga).
     *
     * @param  array<string, mixed>  $filters
     */
    private function applyAttributeFilters(Builder $query, array $filters): void
    {
        $flag = fn (string $key): ?bool => isset($filters[$key])
            ? filter_var($filters[$key], FILTER_VALIDATE_BOOLEAN)
            : null;

        foreach (['gender', 'domicile_status', 'marital_status', 'last_education', 'occupation_id'] as $column) {
            if (isset($filters[$column]) && $filters[$column] !== '') {
                $query->where($column, $filters[$column]);
            }
        }

        if (($active = $flag('is_active')) !== null) {
            $query->where('is_active', $active);
        }

        // Kepala keluarga, atau anggota KK selain kepalanya.
        match ($flag('family_head')) {
            true => $query->where('family_role', FamilyRole::KEPALA_KELUARGA->value),
            false => $query->whereNotNull('family_id')->where(fn (Builder $q) => $q
                ->whereNull('family_role')
                ->orWhere('family_role', '!=', FamilyRole::KEPALA_KELUARGA->value)),
            null => null,
        };

        match ($flag('has_family')) {
            true => $query->whereNotNull('family_id'),
            false => $query->whereNull('family_id'),
            null => null,
        };
    }

    /**
     * Paginasi dengan filter atas kolom terenkripsi (umur dari tanggal
     * lahir, kondisi kesehatan dari health_condition_ids). Hanya id + kolom
     * yang dibutuhkan dari hasil filter lain yang dibaca dan didekripsi
     * (satu kali pindai untuk keduanya), lalu satu halaman warga yang cocok
     * dimuat lengkap dengan urutan yang sama (nama, id). Warga tanpa tanggal
     * lahir tidak ikut filter umur karena umurnya tidak diketahui.
     *
     * $health: 'any' (punya kondisi apa pun), 'none' (tidak punya), atau id
     * item Katalog Disabilitas & Penyakit.
     *
     * @param  list<string>  $relations
     */
    private function paginateDecrypted(Builder $query, ?int $ageMin, ?int $ageMax, ?string $health, int $perPage, array $relations): LengthAwarePaginatorContract
    {
        $byAge = $ageMin !== null || $ageMax !== null;
        [$bornOnOrBefore, $bornAfter] = self::birthDateBounds($ageMin, $ageMax);
        $columns = array_merge(['id'], $byAge ? ['date_of_birth'] : [], $health !== null ? ['health_condition_ids'] : []);

        $matchingIds = [];
        foreach ((clone $query)->select($columns)->cursor() as $citizen) {
            if ($byAge) {
                $born = $citizen->date_of_birth;

                if ($born === null
                    || ($bornOnOrBefore !== null && $born->gt($bornOnOrBefore))
                    || ($bornAfter !== null && $born->lte($bornAfter))) {
                    continue;
                }
            }

            if ($health !== null && ! self::matchesHealth($citizen->health_condition_ids ?? [], $health)) {
                continue;
            }

            $matchingIds[] = $citizen->id;
        }

        $page = Paginator::resolveCurrentPage();
        $pageIds = array_slice($matchingIds, ($page - 1) * $perPage, $perPage);
        $position = array_flip($pageIds);

        $items = $pageIds === []
            ? new Collection
            : Citizen::query()->whereIn('id', $pageIds)->with($relations)->get()
                ->sortBy(fn (Citizen $citizen) => $position[$citizen->id])
                ->values();

        return new LengthAwarePaginator($items, count($matchingIds), $perPage, $page, [
            'path' => Paginator::resolveCurrentPath(),
        ]);
    }

    /** @param  list<int>  $ids */
    private static function matchesHealth(array $ids, string $health): bool
    {
        return match ($health) {
            'any' => $ids !== [],
            'none' => $ids === [],
            default => in_array((int) $health, $ids, true),
        };
    }

    /**
     * Batas tanggal lahir untuk rentang umur (tahun penuh) per hari ini:
     * umur >= $ageMin bila lahir paling lambat hari ini - $ageMin tahun;
     * umur <= $ageMax bila lahir setelah hari ini - ($ageMax + 1) tahun.
     * Warga yang berulang tahun ke-N hari ini sudah berumur N.
     *
     * @return array{0: ?Carbon, 1: ?Carbon} [lahir paling lambat, lahir setelah]
     */
    public static function birthDateBounds(?int $ageMin, ?int $ageMax): array
    {
        $today = Carbon::today();

        return [
            $ageMin === null ? null : $today->copy()->subYearsNoOverflow($ageMin),
            $ageMax === null ? null : $today->copy()->subYearsNoOverflow($ageMax + 1),
        ];
    }

    /**
     * Pencarian NIK tanpa dekripsi massal (NIK tersimpan terenkripsi):
     *  - 16 digit: nik_hash;
     *  - tepat 6 digit (kode kecamatan): nik_prefix6_hash;
     *  - 12-15 digit: nik_prefix12_hash dari 12 digit pertama, lalu NIK
     *    kandidat didekripsi dan dicocokkan dengan seluruh input.
     * Bila index prefix dipotong (BLIND_INDEX_PREFIX_BITS), hasil 6 dan 12
     * digit juga hanya kandidat dan ikut dicocokkan ulang. Panjang lain
     * ditolak IndexCitizenRequest; di sini tidak cocok dengan apa pun.
     *
     * @param  Builder<Citizen>  $query  sudah dibatasi desa dan cakupan pembaca
     * @return Builder<Citizen>
     */
    private function whereNikMatches(Builder $query, string $digits): Builder
    {
        $length = strlen($digits);

        if ($length === 16) {
            return $query->whereNik($digits);
        }

        $prefix = match (true) {
            $length === 6 => 6,
            $length >= 12 && $length < 16 => 12,
            default => null,
        };

        if ($prefix === null) {
            return $query->whereRaw('1 = 0');
        }

        $index = app(BlindIndex::class);
        $column = $query->qualifyColumn("nik_prefix{$prefix}_hash");
        $hash = $index->nikPrefix($digits, $prefix);

        if ($length === $prefix && ! $index->truncatesPrefix()) {
            return $query->where($column, $hash);
        }

        $ids = (clone $query)
            ->where($column, $hash)
            ->get(['id', 'nik'])
            ->filter(fn (Citizen $citizen): bool => str_starts_with((string) $citizen->nik, $digits))
            ->modelKeys();

        return $query->whereKey($ids);
    }

    /**
     * Warga aktif desa ini ber-NIK tersebut (pencarian lewat nik_hash).
     */
    public function findActiveInVillageByNik(string $villageId, string $nik): ?Citizen
    {
        return Citizen::query()
            ->where('village_id', $villageId)
            ->whereNik($nik)
            ->where('is_active', true)
            ->with('family:id,no_kk')
            ->first();
    }

    /**
     * Warga desa ber-NIK ini, aktif maupun nonaktif (mis. almarhum).
     */
    public function findInVillageByNik(string $villageId, string $nik): ?Citizen
    {
        return Citizen::query()
            ->where('village_id', $villageId)
            ->whereNik($nik)
            ->with('family:id,no_kk')
            ->first();
    }

    /** Warga ber-NIK ini (16 digit) di desa mana pun, lewat blind index. */
    public function findByNik(string $nik): ?Citizen
    {
        return Citizen::query()->whereNik($nik)->first();
    }

    public function findOrFail(string $id): Citizen
    {
        return Citizen::query()->findOrFail($id);
    }

    public function findForVillageOrFail(string $id, string $villageId): Citizen
    {
        return Citizen::query()->where('village_id', $villageId)->findOrFail($id);
    }

    public function create(array $data): Citizen
    {
        return Citizen::create($data);
    }

    public function update(Citizen $citizen, array $data): Citizen
    {
        $citizen->update($data);

        return $citizen;
    }

    public function existsFamilyHead(string $familyId, ?string $excludeCitizenId = null): bool
    {
        return Citizen::query()
            ->where('family_id', $familyId)
            ->where('family_role', 'kepala_keluarga')
            ->where('is_active', true)
            ->when($excludeCitizenId, fn ($q) => $q->where('id', '!=', $excludeCitizenId))
            ->exists();
    }

    public function findByFamilyId(string $familyId): Collection
    {
        return Citizen::query()
            ->with(['rt', 'rw', 'hamlet', 'village', 'occupation'])
            ->where('family_id', $familyId)
            ->orderBy('name')
            ->get();
    }

    public function delete(Citizen $citizen): bool
    {
        return $citizen->delete();
    }

    public function distinctWilayah(string $villageId): Collection
    {
        return Citizen::query()
            ->with(['rt.rw'])
            ->where('village_id', $villageId)
            ->select('rt_id')
            ->distinct()
            ->get();
    }

    /**
     * Cek nonaktifkan wilayah: warga aktif yang RT-nya ada di wilayah ini
     * (lewat RT -> RW, sama dengan cakupan Data Penduduk). Cek hapus wilayah
     * ada di ReferenceRepository.
     */
    public function existsActiveByHamlet(int $hamletId): bool
    {
        return Citizen::query()
            ->whereHas('rt.rw', fn ($query) => $query->where('hamlet_id', $hamletId))
            ->where('is_active', true)
            ->exists();
    }

    public function existsActiveByRw(int $rwId): bool
    {
        return Citizen::query()
            ->whereHas('rt', fn ($query) => $query->where('rw_id', $rwId))
            ->where('is_active', true)
            ->exists();
    }

    public function existsActiveByRt(int $rtId): bool
    {
        return Citizen::query()
            ->where('rt_id', $rtId)
            ->where('is_active', true)
            ->exists();
    }

    /**
     * Warga aktif dalam cakupan pembaca, dikelompokkan menurut gender.
     *
     * @return array<string, int> jumlah warga berkunci gender (L/P)
     */
    public function countGroupedByGender(PopulationScope $scope): array
    {
        return $scope->apply(Citizen::query())
            ->where('is_active', true)
            ->selectRaw('gender, COUNT(*) as aggregate')
            ->groupBy('gender')
            ->pluck('aggregate', 'gender')
            ->map(fn ($count): int => (int) $count)
            ->all();
    }

    public function countActiveByVillage(string $villageId): int
    {
        return Citizen::query()
            ->where('village_id', $villageId)
            ->where('is_active', true)
            ->count();
    }
}
