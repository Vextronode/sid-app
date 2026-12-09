<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Katalog Disabilitas & Penyakit per desa (seperti Katalog Pekerjaan).
 * Kategori disimpan sebagai string (bukan enum database) dan divalidasi di
 * aplikasi (HealthConditionCategory). Desa yang sudah terpasang langsung
 * mendapat isi bawaan; desa baru mendapatkannya dari ReferenceDataSeeder.
 * Daftar bawaan di sini sengaja dibekukan (tidak membaca konstanta
 * aplikasi) supaya hasil migration tidak berubah bila bawaan diubah.
 */
return new class extends Migration
{
    private const DEFAULTS = [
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

    public function up(): void
    {
        Schema::create('health_conditions', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('village_id')->constrained()->cascadeOnDelete();
            $table->string('category', 20);
            $table->string('name', 100);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['village_id', 'category']);
        });

        DB::statement('CREATE UNIQUE INDEX health_conditions_village_name_ci_unique ON health_conditions (village_id, LOWER(name))');

        $now = now();

        foreach (DB::table('villages')->pluck('id') as $villageId) {
            DB::table('health_conditions')->insert(array_map(
                fn (array $item, int $order) => [
                    'village_id' => $villageId,
                    'category' => $item[0],
                    'name' => $item[1],
                    'is_active' => true,
                    'sort_order' => $order,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                self::DEFAULTS,
                array_keys(self::DEFAULTS),
            ));
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('health_conditions');
    }
};
