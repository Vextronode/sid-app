<?php

namespace App\Http\Resources;

use App\Models\Citizen;
use App\Support\DomicileDuration;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CitizenResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * NIK dan No KK tidak pernah dikirim plaintext (paths/citizens/citizens.yaml).
     * Nomor akta (lahir, kawin, cerai) utuh hanya untuk pengelola data
     * kependudukan (Staf SIDUTama, Kasi Pemerintahan) dan pemilik datanya;
     * pembaca lain (Kaur, Kades, Sekdes, Kadus, RW, RT) melihat versi
     * tersamar.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $document = fn (?string $number): ?string => $this->seesDocumentNumbers($request) ? $number : $this->mask($number);

        return [
            'id' => $this->id,
            'village_id' => $this->village_id,
            'nik_masked' => $this->mask($this->nik),
            'name' => $this->name,
            'date_of_birth' => $this->date_of_birth,
            'place_of_birth' => $this->place_of_birth,
            'gender' => $this->gender,
            'blood_type' => $this->blood_type,
            'address' => $this->address,
            'rt_id' => $this->rt_id,
            'rw_id' => $this->rt?->rw_id,
            'hamlet_id' => $this->hamlet_id,
            'family_id' => $this->family_id,
            'family' => $this->when(
                $this->relationLoaded('family') && $this->family,
                fn () => [
                    'id' => $this->family->id,
                    'no_kk_masked' => $this->mask($this->family->no_kk),
                ]
            ),
            'family_role' => $this->family_role,
            'father_id' => $this->father_id,
            'mother_id' => $this->mother_id,
            'father_name_text' => $this->father_name_text,
            'mother_name_text' => $this->mother_name_text,
            // Nama ibu kandung: ibu yang tertaut di data penduduk, atau teks bila tidak tertaut.
            'mother_name' => $this->when(
                $this->relationLoaded('mother'),
                fn () => $this->mother?->name ?? $this->mother_name_text,
            ),
            'marital_status' => $this->marital_status,
            'occupation_id' => $this->occupation_id,
            'occupation' => $this->occupation?->name,
            'religion' => $this->religion,
            'last_education' => $this->last_education,
            'domicile_status' => $this->domicile_status,
            'current_domicile' => $this->current_domicile,
            'residency_type' => $this->residency_type,
            'origin_region' => $this->origin_region,
            // Nilai awal isian lama berdomisili (prefill_from_applicant), bukan data tersimpan.
            'domicile_duration_hint' => $this->resource instanceof Citizen ? DomicileDuration::hint($this->resource) : null,
            // Dokumen & keterangan tambahan (F-1.01).
            'title_front' => $this->title_front,
            'title_back' => $this->title_back,
            'birth_certificate_number' => $document($this->birth_certificate_number),
            'marriage_certificate_number' => $document($this->marriage_certificate_number),
            'marriage_date' => $this->marriage_date?->toDateString(),
            'divorce_certificate_number' => $document($this->divorce_certificate_number),
            'divorce_date' => $this->divorce_date?->toDateString(),
            // Kondisi kesehatan dari Katalog Disabilitas & Penyakit;
            // has_disorder dan disability (nama dipisah koma) diturunkan darinya.
            'has_disorder' => (bool) $this->has_disorder,
            'health_condition_ids' => $this->health_condition_ids ?? [],
            'health_conditions' => $this->healthConditionList()->map(fn ($condition) => [
                'id' => $condition->id,
                'category' => $condition->category,
                'name' => $condition->name,
            ])->values(),
            'disability' => $this->disability,
            'data_source' => $this->data_source,
            'last_verified_at' => $this->last_verified_at,
            'sync_status' => $this->sync_status,
            'is_active' => $this->is_active,
            'village' => new VillageResource($this->whenLoaded('village')),
            'rt' => new RtResource($this->whenLoaded('rt')),
            'rw' => new RwResource($this->whenLoaded('rw')),
            'hamlet' => new HamletResource($this->whenLoaded('hamlet')),
        ];
    }

    private function seesDocumentNumbers(Request $request): bool
    {
        $viewer = $request->user();

        return $viewer !== null && (
            in_array($viewer->role, ['staf_sid', 'kasi_pemerintahan'], true)
            || ($viewer->citizen_id !== null && $viewer->citizen_id === $this->id)
        );
    }

    private function mask(?string $value): ?string
    {
        if (! $value) {
            return null;
        }

        return str_repeat('*', max(strlen($value) - 4, 0)).substr($value, -4);
    }
}
