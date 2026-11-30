<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Persiapan blind index berkunci (migration baru, bukan mengedit migration
 * lama, agar jalur upgrade dari database berisi data ikut teruji):
 *  - letter_signatures.target_nik: NIK saksi terenkripsi, sumber untuk
 *    menghitung ulang target_nik_hash saat kunci diganti, sama seperti
 *    citizens.nik dan families.no_kk;
 *  - letters.applicant_nik_hash dihapus: tidak pernah dibaca, surat sudah
 *    tertaut ke warga lewat citizen_id.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('letter_signatures', function (Blueprint $table) {
            $table->text('target_nik')->nullable();
        });

        Schema::table('letters', function (Blueprint $table) {
            $table->dropIndex(['applicant_nik_hash']);
            $table->dropColumn('applicant_nik_hash');
        });
    }

    /**
     * Mengembalikan struktur, bukan nilai: applicant_nik_hash kembali
     * nullable karena hash surat yang sudah ada tidak dihitung ulang.
     */
    public function down(): void
    {
        Schema::table('letters', function (Blueprint $table) {
            $table->string('applicant_nik_hash', 64)->nullable()->index();
        });

        Schema::table('letter_signatures', function (Blueprint $table) {
            $table->dropColumn('target_nik');
        });
    }
};
