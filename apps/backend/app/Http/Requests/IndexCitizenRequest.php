<?php

namespace App\Http\Requests;

use App\Enums\DomicileStatus;
use App\Enums\LastEducation;
use App\Support\CitizenLabels;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class IndexCitizenRequest extends FormRequest
{
    public const NIK_TOO_SHORT = 'Masukkan minimal 6 digit NIK.';

    public const NIK_PREFIX_LENGTH = 'Masukkan 6 digit kode wilayah atau minimal 12 digit NIK.';

    public const NIK_TOO_LONG = 'NIK terdiri dari 16 digit.';

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:100', $this->nikSearchRule()],
            'hamlet_id' => ['nullable', 'integer'],
            'rw_id' => ['nullable', 'integer'],
            'rt_id' => ['nullable', 'integer'],
            // Umur dalam tahun penuh; age_max inklusif (age_max=16 = di bawah 17).
            'age_min' => ['nullable', 'integer', 'min:0', 'max:150'],
            'age_max' => ['nullable', 'integer', 'min:0', 'max:150', Rule::when($this->filled('age_min'), 'gte:age_min')],
            'gender' => ['nullable', Rule::in(['L', 'P'])],
            // 1 = kepala keluarga, 0 = anggota KK selain kepala.
            'family_head' => ['nullable', 'boolean'],
            'domicile_status' => ['nullable', Rule::enum(DomicileStatus::class)],
            'is_active' => ['nullable', 'boolean'],
            'marital_status' => ['nullable', Rule::in(array_keys(CitizenLabels::MARITAL_STATUS))],
            'last_education' => ['nullable', Rule::enum(LastEducation::class)],
            'occupation_id' => ['nullable', 'integer'],
            // 0 = warga yang belum masuk KK mana pun.
            'has_family' => ['nullable', 'boolean'],
            // any = punya disabilitas/penyakit apa pun, none = tidak punya,
            // atau id item Katalog Disabilitas & Penyakit.
            'health_condition' => ['nullable', 'string', 'regex:/^(any|none|[1-9][0-9]{0,9})$/'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function attributes(): array
    {
        return [
            'age_min' => 'umur minimal',
            'age_max' => 'umur maksimal',
            'gender' => 'jenis kelamin',
            'family_head' => 'status dalam KK',
            'domicile_status' => 'status domisili',
            'is_active' => 'status penduduk',
            'marital_status' => 'status perkawinan',
            'last_education' => 'pendidikan terakhir',
            'occupation_id' => 'pekerjaan',
            'has_family' => 'kepemilikan KK',
            'health_condition' => 'disabilitas/penyakit',
        ];
    }

    /**
     * Pencarian berupa angka dianggap NIK (teks lain dicari di nama). NIK
     * tersimpan terenkripsi, jadi yang bisa dicari hanya NIK lengkap, 6 digit
     * kode wilayah, atau 12-15 digit awal (CitizenRepository). 7-11 digit
     * ditolak: satu-satunya cara melayaninya adalah mendekripsi seluruh warga
     * sekecamatan.
     */
    private function nikSearchRule(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail): void {
            if (! is_string($value) || ! ctype_digit($value)) {
                return;
            }

            $length = strlen($value);

            match (true) {
                $length < 6 => $fail(self::NIK_TOO_SHORT),
                $length > 6 && $length < 12 => $fail(self::NIK_PREFIX_LENGTH),
                $length > 16 => $fail(self::NIK_TOO_LONG),
                default => null,
            };
        };
    }
}
