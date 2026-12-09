<?php

namespace App\Support;

/**
 * Dokumen & keterangan tambahan warga untuk Formulir Biodata Keluarga
 * (F-1.01): gelar, akta lahir/perkawinan/perceraian, dan kondisi kesehatan
 * (kelainan fisik & mental). Semua opsional; dipakai form Data Penduduk
 * (tambah/ubah), impor Excel, dan Terapkan layanan Fxx. Nomor akta dan
 * daftar kondisi kesehatan disimpan terenkripsi (cast di Citizen).
 *
 * Kondisi kesehatan diterima sebagai health_condition_ids (id Katalog
 * Disabilitas & Penyakit, dari form) atau teks `disability` (nama item
 * katalog, dari isian surat); CitizenService menerjemahkan keduanya dan
 * menurunkan has_disorder dari hasilnya.
 */
class CitizenDocumentRules
{
    /** Kolom yang disimpan terenkripsi (tidak dapat dicari/difilter di database). */
    public const ENCRYPTED = ['birth_certificate_number', 'marriage_certificate_number', 'divorce_certificate_number', 'health_condition_ids'];

    /**
     * @return array<string, array<int, string>>
     */
    public static function rules(): array
    {
        return [
            'title_front' => ['nullable', 'string', 'max:30'],
            'title_back' => ['nullable', 'string', 'max:30'],
            'birth_certificate_number' => ['nullable', 'string', 'max:50'],
            'marriage_certificate_number' => ['nullable', 'string', 'max:50'],
            'marriage_date' => ['nullable', 'date'],
            'divorce_certificate_number' => ['nullable', 'string', 'max:50'],
            'divorce_date' => ['nullable', 'date'],
            'has_disorder' => ['nullable', 'boolean'],
            // Jenis kelainan (nama item katalog) bila isian surat menandai "ada".
            'disability' => ['nullable', 'required_if_accepted:has_disorder', 'string', 'max:255'],
            'health_condition_ids' => ['nullable', 'array', 'max:30'],
            'health_condition_ids.*' => ['integer', 'distinct'],
        ];
    }
}
