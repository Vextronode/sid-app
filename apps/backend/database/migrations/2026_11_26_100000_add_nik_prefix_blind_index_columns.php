<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Blind index prefix NIK untuk pencarian sebagian di Data Penduduk:
 * 6 digit pertama (kode kecamatan) dan 12 digit pertama (kode wilayah +
 * tanggal lahir). Nullable: warga yang sudah ada diisi oleh
 * `php artisan blind-index:rehash`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('citizens', function (Blueprint $table) {
            $table->string('nik_prefix6_hash', 64)->nullable()->index();
            $table->string('nik_prefix12_hash', 64)->nullable()->index();
        });
    }

    public function down(): void
    {
        Schema::table('citizens', function (Blueprint $table) {
            $table->dropIndex(['nik_prefix6_hash']);
            $table->dropIndex(['nik_prefix12_hash']);
            $table->dropColumn(['nik_prefix6_hash', 'nik_prefix12_hash']);
        });
    }
};
