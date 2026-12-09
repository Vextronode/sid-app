<?php

namespace App\Support;

use App\Models\Citizen;
use App\Models\HealthCondition;
use Illuminate\Database\Eloquent\Collection;

/**
 * Bantuan Katalog Disabilitas & Penyakit. Warga menyimpan daftar id item
 * katalog terenkripsi (citizens.health_condition_ids), jadi pencocokan dan
 * penghitungan pemakaian dilakukan di aplikasi, bukan lewat relasi database.
 */
class HealthConditionCatalog
{
    /**
     * Cocokkan teks bebas (impor Excel, isian surat F-1.01) ke item katalog
     * desa, tanpa membedakan huruf besar/kecil. Teks utuh dicoba dulu
     * (nama lama bisa memuat koma), lalu dipecah per koma/titik koma.
     *
     * @return array{ids: list<int>, unknown: list<string>, inactive: list<string>}
     */
    public static function resolve(string $villageId, ?string $text): array
    {
        $result = ['ids' => [], 'unknown' => [], 'inactive' => []];
        $text = trim((string) $text);

        if ($text === '') {
            return $result;
        }

        $catalog = HealthCondition::query()->where('village_id', $villageId)->get()
            ->keyBy(fn (HealthCondition $condition) => self::key($condition->name));

        $names = $catalog->has(self::key($text))
            ? [$text]
            : array_filter(array_map('trim', preg_split('/[,;\n]+/', $text) ?: []), fn ($name) => $name !== '');

        foreach ($names as $name) {
            $condition = $catalog->get(self::key($name));

            match (true) {
                $condition === null => $result['unknown'][] = $name,
                ! $condition->is_active => $result['inactive'][] = $name,
                default => $result['ids'][] = $condition->id,
            };
        }

        $result['ids'] = array_values(array_unique($result['ids']));

        return $result;
    }

    /**
     * Isi relasi semu `healthConditions` (item katalog, urut kategori lalu
     * urutan katalog) untuk banyak warga sekaligus: satu query untuk satu
     * halaman daftar.
     *
     * @param  iterable<Citizen>  $citizens
     */
    public static function load(iterable $citizens): void
    {
        $citizens = collect($citizens);
        $ids = $citizens->flatMap(fn (Citizen $citizen) => $citizen->health_condition_ids ?? [])->unique()->values();

        $conditions = $ids->isEmpty()
            ? new Collection
            : HealthCondition::query()->whereIn('id', $ids)->orderBy('category')->orderBy('sort_order')->orderBy('name')->get();

        foreach ($citizens as $citizen) {
            $own = $citizen->health_condition_ids ?? [];
            $citizen->setRelation(
                'healthConditions',
                $conditions->filter(fn (HealthCondition $condition) => in_array($condition->id, $own, true)
                    && $condition->village_id === $citizen->village_id)->values(),
            );
        }
    }

    /** Jumlah warga desa yang memakai item ini (mendekripsi daftar kondisi warga). */
    public static function usage(HealthCondition $condition): int
    {
        $count = 0;

        $citizens = Citizen::query()
            ->where('village_id', $condition->village_id)
            ->whereNotNull('health_condition_ids')
            ->select(['id', 'health_condition_ids'])
            ->cursor();

        foreach ($citizens as $citizen) {
            if (in_array($condition->id, $citizen->health_condition_ids ?? [], true)) {
                $count++;
            }
        }

        return $count;
    }

    /**
     * Jumlah pemakaian semua item katalog desa sekaligus (satu kali pindai).
     *
     * @return array<int, int> id item => jumlah warga
     */
    public static function usageCounts(string $villageId): array
    {
        $counts = [];

        $citizens = Citizen::query()
            ->where('village_id', $villageId)
            ->whereNotNull('health_condition_ids')
            ->select(['id', 'health_condition_ids'])
            ->cursor();

        foreach ($citizens as $citizen) {
            foreach ($citizen->health_condition_ids ?? [] as $id) {
                $counts[$id] = ($counts[$id] ?? 0) + 1;
            }
        }

        return $counts;
    }

    private static function key(string $name): string
    {
        return mb_strtolower(preg_replace('/\s+/', ' ', trim($name)) ?? '');
    }
}
