<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Ajukan ulang pendaftaran akun dari dalam aplikasi setelah ditolak: cukup
 * foto wajah baru dari kamera, aturan fotonya sama dengan halaman Daftar.
 */
class ReapplyAccountRegistrationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'photo' => ['required', 'image', 'mimes:jpeg,png,webp', 'max:5120', 'dimensions:ratio=1/1'],
        ];
    }

    public function messages(): array
    {
        return [
            'photo.required' => 'Ambil foto wajah Anda dengan kamera.',
            'photo.image' => 'Foto tidak valid. Ambil ulang dengan kamera.',
            'photo.mimes' => 'Foto tidak valid. Ambil ulang dengan kamera.',
            'photo.max' => 'Ukuran foto maksimal 5 MB.',
            'photo.dimensions' => 'Foto harus persegi (1:1). Ambil ulang dan atur fotonya di aplikasi.',
        ];
    }
}
