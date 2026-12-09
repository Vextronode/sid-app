<?php

namespace App\Services;

use App\Enums\HealthConditionCategory;
use App\Exceptions\HealthConditionInUseException;
use App\Models\HealthCondition;
use App\Models\User;
use App\Models\Village;
use App\Support\HealthConditionCatalog;
use App\Support\PopulationScope;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Katalog Disabilitas & Penyakit per desa. Dibaca semua pengguna desa
 * (form warga, filter Data Penduduk); dikelola Staf SIDUTama dan Kasi
 * Pemerintahan. Item yang masih dipakai warga tidak bisa dihapus, hanya
 * dinonaktifkan.
 */
class HealthConditionService
{
    /** Isi bawaan desa baru (desa yang sudah ada diisi migration). */
    public const DEFAULTS = [
        ['disabilitas', 'Disabilitas Fisik'],
        ['disabilitas', 'Disabilitas Intelektual'],
        ['disabilitas', 'Disabilitas Mental'],
        ['disabilitas', 'Disabilitas Sensorik Wicara'],
        ['disabilitas', 'Disabilitas Sensorik Rungu'],
        ['disabilitas', 'Disabilitas Sensorik Netra'],
        ['disabilitas', 'Disabilitas Ganda'],
        ['penyakit', 'Hipertensi'],
        ['penyakit', 'Diabetes Melitus'],
        ['penyakit', 'Penyakit Jantung'],
        ['penyakit', 'Stroke'],
        ['penyakit', 'Tuberkulosis (TBC)'],
        ['penyakit', 'Asma'],
        ['penyakit', 'Penyakit Paru Obstruktif Kronis (PPOK)'],
        ['penyakit', 'Gagal Ginjal Kronis'],
        ['penyakit', 'Kanker'],
        ['penyakit', 'Hepatitis'],
        ['penyakit', 'HIV/AIDS'],
        ['penyakit', 'Kusta'],
    ];

    private const DUPLICATE_MESSAGE = 'Nama disabilitas/penyakit sudah digunakan di desa ini.';

    /**
     * Item aktif desa pengguna; pengelola dapat meminta item nonaktif
     * sekaligus jumlah warga pemakainya.
     *
     * @return Collection<int, HealthCondition>
     */
    public function list(User $user, bool $includeInactive = false): Collection
    {
        if (! $user->village_id) {
            throw new HttpException(403, 'Akun belum terhubung ke desa.');
        }

        $conditions = HealthCondition::query()
            ->where('village_id', $user->village_id)
            ->when(! $includeInactive, fn ($query) => $query->where('is_active', true))
            ->orderBy('category')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        if ($includeInactive) {
            $counts = HealthConditionCatalog::usageCounts($user->village_id);
            $conditions->each(fn (HealthCondition $condition) => $condition->setAttribute('citizens_count', $counts[$condition->id] ?? 0));
        }

        return $conditions;
    }

    public function create(User $user, array $data): HealthCondition
    {
        $villageId = $this->villageId($user);
        $this->guardUniqueName($villageId, $data['name']);

        try {
            return HealthCondition::create([
                ...$data,
                'village_id' => $villageId,
                'is_active' => $data['is_active'] ?? true,
                'sort_order' => $data['sort_order']
                    ?? (int) HealthCondition::query()->where('village_id', $villageId)->max('sort_order') + 1,
            ]);
        } catch (QueryException $exception) {
            $this->throwIfNameUniqueViolation($exception);
            throw $exception;
        }
    }

    public function update(User $user, int $id, array $data): HealthCondition
    {
        $villageId = $this->villageId($user);
        $condition = HealthCondition::query()->where('village_id', $villageId)->findOrFail($id);

        if (array_key_exists('name', $data)) {
            $this->guardUniqueName($villageId, $data['name'], $condition->id);
        }

        try {
            $condition->update($data);
        } catch (QueryException $exception) {
            $this->throwIfNameUniqueViolation($exception);
            throw $exception;
        }

        return $condition;
    }

    public function delete(User $user, int $id): void
    {
        $villageId = $this->villageId($user);
        $condition = HealthCondition::query()->where('village_id', $villageId)->findOrFail($id);

        DB::transaction(function () use ($condition): void {
            $usage = HealthConditionCatalog::usage($condition);

            if ($usage > 0) {
                throw new HealthConditionInUseException($usage);
            }

            $condition->delete();
        });
    }

    public function seedDefaultsForVillage(Village $village): void
    {
        foreach (self::DEFAULTS as $sortOrder => [$category, $name]) {
            HealthCondition::query()->updateOrCreate(
                ['village_id' => $village->id, 'name' => $name],
                ['category' => HealthConditionCategory::from($category), 'is_active' => true, 'sort_order' => $sortOrder],
            );
        }
    }

    private function guardUniqueName(string $villageId, string $name, ?int $excludeId = null): void
    {
        $duplicate = HealthCondition::query()
            ->where('village_id', $villageId)
            ->whereRaw('LOWER(name) = ?', [mb_strtolower($name)])
            ->when($excludeId !== null, fn ($query) => $query->whereKeyNot($excludeId))
            ->exists();

        if ($duplicate) {
            throw ValidationException::withMessages(['name' => [self::DUPLICATE_MESSAGE]]);
        }
    }

    private function throwIfNameUniqueViolation(QueryException $exception): void
    {
        if (str_contains(strtolower($exception->getMessage()), 'health_conditions_village_name_ci_unique')) {
            throw ValidationException::withMessages(['name' => [self::DUPLICATE_MESSAGE]]);
        }
    }

    private function villageId(User $user): string
    {
        if (! PopulationScope::canManage($user) || ! $user->is_active || ! $user->village_id) {
            throw new HttpException(403, PopulationScope::managerLabel().' aktif dengan desa yang valid diperlukan.');
        }

        return $user->village_id;
    }
}
