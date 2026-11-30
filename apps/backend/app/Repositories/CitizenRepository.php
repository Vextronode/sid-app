<?php

namespace App\Repositories;

use App\Models\Citizen;
use App\Support\BlindIndex;
use App\Support\PopulationScope;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;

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
     * @param  array{search?: ?string, hamlet_id?: int|string|null, rw_id?: int|string|null, rt_id?: int|string|null, per_page?: int|string|null}  $filters
     */
    public function paginateWithWilayah(string $villageId, array $filters = [], ?PopulationScope $scope = null): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return Citizen::query()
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
            // Dusun warga dibaca dari RW-nya (sama dengan filter hamlet_id di atas).
            ->with(['rt', 'rw.hamlet', 'hamlet', 'village', 'occupation', 'family'])
            ->orderBy('name')
            ->orderBy('id')
            ->paginate((int) ($filters['per_page'] ?? self::DEFAULT_PER_PAGE));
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
