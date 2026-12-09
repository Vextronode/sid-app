<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Jenis disabilitas warga pindah dari teks bebas terenkripsi
 * (citizens.disability) ke daftar id Katalog Disabilitas & Penyakit yang
 * juga terenkripsi (citizens.health_condition_ids, JSON terurut).
 *
 * Backfill per warga: teks lama dicocokkan (tanpa membedakan huruf besar/
 * kecil) dengan nama di katalog desanya; bila tidak ada, teks itu dijadikan
 * item baru berkategori disabilitas supaya tidak ada data yang hilang dan
 * bisa dirapikan pengelola. Warga yang ditandai berkelainan tanpa jenis
 * ditautkan ke item "Disabilitas Lainnya" agar tandanya tetap ada
 * (has_disorder kini diturunkan dari daftar kondisi). Ditulis lewat query
 * builder: tanpa event model dan tanpa entri Log Aktivitas.
 */
return new class extends Migration
{
    private const UNSPECIFIED = 'Disabilitas Lainnya';

    public function up(): void
    {
        Schema::table('citizens', function (Blueprint $table) {
            $table->text('health_condition_ids')->nullable();
        });

        /** @var array<string, array<string, int>> $catalogs village_id => lower(name) => id */
        $catalogs = [];

        DB::table('citizens')
            ->where(fn ($query) => $query->whereNotNull('disability')->orWhereNotNull('has_disorder'))
            ->orderBy('id')
            ->select(['id', 'village_id', 'disability', 'has_disorder'])
            ->chunk(500, function ($rows) use (&$catalogs) {
                foreach ($rows as $row) {
                    $name = $row->disability === null ? '' : trim((string) $this->decrypt($row->disability));
                    $hasDisorder = $row->has_disorder !== null && $this->decrypt($row->has_disorder) === '1';

                    if ($name === '' && ! $hasDisorder) {
                        continue;
                    }

                    $catalogs[$row->village_id] ??= $this->catalog($row->village_id);
                    $id = $this->conditionId($catalogs[$row->village_id], $row->village_id, $name !== '' ? $name : self::UNSPECIFIED);

                    DB::table('citizens')->where('id', $row->id)->update([
                        'health_condition_ids' => Crypt::encryptString((string) json_encode([$id])),
                        'has_disorder' => Crypt::encryptString('1'),
                    ]);
                }
            });

        Schema::table('citizens', function (Blueprint $table) {
            $table->dropColumn('disability');
        });
    }

    public function down(): void
    {
        Schema::table('citizens', function (Blueprint $table) {
            $table->text('disability')->nullable();
        });

        $names = DB::table('health_conditions')->pluck('name', 'id');

        DB::table('citizens')->whereNotNull('health_condition_ids')->orderBy('id')
            ->select(['id', 'health_condition_ids'])
            ->chunk(500, function ($rows) use ($names) {
                foreach ($rows as $row) {
                    $ids = json_decode((string) $this->decrypt($row->health_condition_ids), true) ?? [];
                    $text = collect($ids)->map(fn ($id) => $names[$id] ?? null)->filter()->implode(', ');

                    DB::table('citizens')->where('id', $row->id)->update([
                        'disability' => $text === '' ? null : Crypt::encryptString(mb_substr($text, 0, 100)),
                    ]);
                }
            });

        Schema::table('citizens', function (Blueprint $table) {
            $table->dropColumn('health_condition_ids');
        });
    }

    private function decrypt(string $value): ?string
    {
        try {
            return Crypt::decryptString($value);
        } catch (Throwable) {
            return null;
        }
    }

    /** @return array<string, int> */
    private function catalog(string $villageId): array
    {
        return DB::table('health_conditions')->where('village_id', $villageId)->pluck('id', 'name')
            ->mapWithKeys(fn ($id, $name) => [mb_strtolower($name) => (int) $id])
            ->all();
    }

    /** @param  array<string, int>  $catalog */
    private function conditionId(array &$catalog, string $villageId, string $name): int
    {
        $name = mb_substr($name, 0, 100);
        $key = mb_strtolower($name);

        if (! isset($catalog[$key])) {
            $order = (int) DB::table('health_conditions')->where('village_id', $villageId)->max('sort_order') + 1;
            $catalog[$key] = (int) DB::table('health_conditions')->insertGetId([
                'village_id' => $villageId,
                'category' => 'disabilitas',
                'name' => $name,
                'is_active' => true,
                'sort_order' => $order,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        return $catalog[$key];
    }
};
