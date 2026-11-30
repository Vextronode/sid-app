<?php

namespace App\Http\Requests;

use Closure;
use Illuminate\Foundation\Http\FormRequest;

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
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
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
