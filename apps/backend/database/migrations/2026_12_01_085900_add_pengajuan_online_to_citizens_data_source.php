<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const BEFORE = ['manual_input_desa', 'import_excel', 'dukcapil_sync'];

    // Warga dari pengajuan data penduduk publik yang disetujui petugas.
    private const AFTER = [...self::BEFORE, 'pengajuan_online'];

    public function up(): void
    {
        $this->allow(self::AFTER);
    }

    public function down(): void
    {
        DB::table('citizens')->where('data_source', 'pengajuan_online')->update(['data_source' => 'manual_input_desa']);

        $this->allow(self::BEFORE);
    }

    /**
     * Enum Laravel di PostgreSQL adalah varchar + CHECK constraint
     * `citizens_data_source_check`; constraint itu yang diganti. Driver lain
     * (SQLite saat test) memakai ->change(), yang di SQLite membangun ulang
     * tabel dan menghapus klausa WHERE partial index, jadi index satu kepala
     * keluarga aktif per KK dibuat ulang (lihat
     * 2026_09_12_090000_add_family_id_foreign_to_citizens_table).
     *
     * @param  list<string>  $values
     */
    private function allow(array $values): void
    {
        if (Schema::getConnection()->getDriverName() === 'pgsql') {
            $list = implode(', ', array_map(fn (string $value): string => "'{$value}'", $values));

            DB::statement('ALTER TABLE citizens DROP CONSTRAINT IF EXISTS citizens_data_source_check');
            DB::statement("ALTER TABLE citizens ADD CONSTRAINT citizens_data_source_check CHECK (data_source::text IN ({$list}))");

            return;
        }

        Schema::table('citizens', function (Blueprint $table) use ($values) {
            $table->enum('data_source', $values)->default('manual_input_desa')->change();
        });

        DB::statement('DROP INDEX IF EXISTS citizens_single_active_head_unique');
        DB::statement(
            'CREATE UNIQUE INDEX citizens_single_active_head_unique ON citizens (family_id) '
            ."WHERE family_role = 'kepala_keluarga' AND is_active"
        );
    }
};
