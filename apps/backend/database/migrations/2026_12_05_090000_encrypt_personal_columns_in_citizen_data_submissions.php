<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Kolom pribadi pengajuan yang di citizens/families juga terenkripsi. */
    private const SUBMISSION_COLUMNS = ['family_address'];

    private const MEMBER_COLUMNS = ['place_of_birth', 'date_of_birth', 'father_name_text', 'mother_name_text'];

    public function up(): void
    {
        // Ciphertext lebih panjang dari varchar dan bukan tanggal, jadi kolom
        // anggota menjadi `text` (family_address sudah `text`).
        Schema::table('citizen_data_submission_members', function (Blueprint $table) {
            $table->text('place_of_birth')->nullable()->change();
            $table->text('date_of_birth')->change();
            $table->text('father_name_text')->nullable()->change();
            $table->text('mother_name_text')->nullable()->change();
        });

        $this->transform('citizen_data_submissions', self::SUBMISSION_COLUMNS, fn (string $value): string => Crypt::encryptString($value));
        // Tanggal disimpan `Y-m-d` terenkripsi, sama seperti cast EncryptedDate.
        $this->transform('citizen_data_submission_members', self::MEMBER_COLUMNS, fn (string $value): string => Crypt::encryptString(
            preg_match('/^\d{4}-\d{2}-\d{2}/', $value) === 1 ? substr($value, 0, 10) : $value,
        ));
    }

    public function down(): void
    {
        $decrypt = fn (string $value): string => Crypt::decryptString($value);
        $this->transform('citizen_data_submissions', self::SUBMISSION_COLUMNS, $decrypt);
        $this->transform('citizen_data_submission_members', self::MEMBER_COLUMNS, $decrypt);

        Schema::table('citizen_data_submission_members', function (Blueprint $table) {
            $table->string('place_of_birth', 100)->nullable()->change();
            $table->string('father_name_text')->nullable()->change();
            $table->string('mother_name_text')->nullable()->change();
        });

        // PostgreSQL tidak punya cast otomatis text -> date.
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE citizen_data_submission_members ALTER COLUMN date_of_birth TYPE date USING date_of_birth::date');
        } else {
            Schema::table('citizen_data_submission_members', function (Blueprint $table) {
                $table->date('date_of_birth')->change();
            });
        }
    }

    /**
     * @param  list<string>  $columns
     */
    private function transform(string $table, array $columns, Closure $convert): void
    {
        DB::table($table)->select(['id', ...$columns])->orderBy('id')->chunk(500, function ($rows) use ($table, $columns, $convert): void {
            foreach ($rows as $row) {
                $values = [];

                foreach ($columns as $column) {
                    if ($row->{$column} !== null) {
                        $values[$column] = $convert((string) $row->{$column});
                    }
                }

                if ($values !== []) {
                    DB::table($table)->where('id', $row->id)->update($values);
                }
            }
        });
    }
};
