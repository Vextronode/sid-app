<?php

use App\Models\CitizenDataSubmission;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Kode pengajuan pendek (PD-XXXX-XXXX) yang bisa dicatat warga: cek
        // status dari perangkat lain dengan kode + No KK, dan disebutkan ke
        // petugas. Token klaim panjang tetap dipakai di perangkat pengaju.
        Schema::table('citizen_data_submissions', function (Blueprint $table) {
            $table->string('code', 12)->nullable()->unique();
        });

        // Pengajuan yang sudah ada sebelum kolom ini.
        DB::table('citizen_data_submissions')->whereNull('code')->orderBy('id')->pluck('id')->each(
            fn (int $id) => DB::table('citizen_data_submissions')->where('id', $id)->update(['code' => CitizenDataSubmission::generateCode()]),
        );
    }

    public function down(): void
    {
        Schema::table('citizen_data_submissions', function (Blueprint $table) {
            $table->dropUnique(['code']);
            $table->dropColumn('code');
        });
    }
};
