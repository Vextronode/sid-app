<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Pengajuan data penduduk dari halaman publik: warga yang belum
        // terdata di desa mengajukan datanya sendiri (satu orang atau satu
        // KK) dengan foto KK, foto KTP, dan foto wajah. Diperiksa Staf
        // SIDUTama/Kasi Pemerintahan; disetujui = KK dan warga dibuat di
        // data induk penduduk. Pengaju memantau status dengan token klaim.
        Schema::create('citizen_data_submissions', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('village_id')->constrained()->cascadeOnDelete();
            $table->foreignId('rt_id')->constrained('rts')->noActionOnDelete();
            // person: anggota baru untuk satu KK; family: seluruh anggota KK.
            $table->string('scope', 20);
            // No KK terenkripsi + blind index (sama seperti families).
            $table->text('no_kk');
            $table->string('no_kk_hash');
            $table->text('family_address');
            $table->string('residency_type', 20)->default('lokal');
            $table->string('origin_region')->nullable();
            // Nomor HP pengaju, terenkripsi; dihubungi petugas bila perlu.
            $table->text('phone');
            // Foto KK dan foto wajah pengaju (disk privat); dihapus begitu diputuskan.
            $table->string('kk_photo_path')->nullable();
            $table->string('face_photo_path')->nullable();
            $table->string('claim_token_hash', 64)->unique();
            $table->string('status', 20)->default('pending');
            $table->string('requester_ip', 45)->nullable();
            // KK di data induk: yang sudah ada saat disetujui, atau yang dibuat.
            $table->foreignUuid('family_id')->nullable()->constrained('families')->nullOnDelete();
            $table->foreignUuid('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->text('decision_notes')->nullable();
            $table->timestamps();

            $table->index(['village_id', 'status'], 'idx_citizen_data_submissions_village_status');
        });

        // Satu pengajuan menunggu per No KK, juga untuk dua kiriman bersamaan.
        DB::statement(
            'CREATE UNIQUE INDEX citizen_data_submissions_single_pending_unique ON citizen_data_submissions (no_kk_hash) '
            ."WHERE status = 'pending'"
        );

        Schema::create('citizen_data_submission_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('citizen_data_submission_id')->constrained()->cascadeOnDelete();
            $table->text('nik');
            $table->string('nik_hash');
            $table->string('name', 100);
            $table->string('place_of_birth', 100)->nullable();
            $table->date('date_of_birth');
            $table->string('gender', 1);
            $table->string('religion', 20)->nullable();
            $table->string('marital_status', 40)->nullable();
            $table->string('last_education', 20)->nullable();
            $table->string('family_role', 30);
            $table->foreignId('occupation_id')->nullable()->constrained('occupations')->nullOnDelete();
            $table->string('father_name_text')->nullable();
            $table->string('mother_name_text')->nullable();
            // Anggota yang mengajukan (pemilik foto wajah).
            $table->boolean('is_applicant')->default(false);
            // Foto KTP; anak yang belum ber-KTP boleh kosong.
            $table->string('ktp_photo_path')->nullable();
            // Warga yang dibuat saat disetujui.
            $table->foreignUuid('citizen_id')->nullable()->constrained('citizens')->nullOnDelete();
            $table->timestamps();

            $table->index('nik_hash', 'idx_citizen_data_submission_members_nik_hash');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('citizen_data_submission_members');
        Schema::dropIfExists('citizen_data_submissions');
    }
};
