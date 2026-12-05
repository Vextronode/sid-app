<?php

namespace App\Http\Resources;

use App\Models\CitizenDataSubmission;
use App\Models\CitizenDataSubmissionMember;
use App\Support\CitizenLabels;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Pengajuan data penduduk untuk pemeriksa (Staf SIDUTama/Kasi
 * Pemerintahan). Di daftar, NIK, No KK, dan nomor HP hanya tersamar. Di
 * rincian ($revealIdentity) nilainya utuh, karena petugas ini mencocokkannya
 * dengan foto KK/KTP lalu memasukkannya ke data induk penduduk; pembukaannya
 * dicatat CitizenDataSubmissionService::find.
 *
 * `family_exists` dan `registered` (NIK sudah terdata) dihitung sekaligus
 * per halaman oleh CitizenDataSubmissionService::reviewFlags.
 *
 * @property CitizenDataSubmission $resource
 */
class CitizenDataSubmissionResource extends JsonResource
{
    /**
     * @param  array{family_exists: bool|null, registered: array<int, bool|null>}  $flags
     */
    public function __construct(
        CitizenDataSubmission $resource,
        private readonly array $flags,
        private readonly bool $revealIdentity = false,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $submission = $this->resource;
        $rt = $submission->rt;
        $reveal = $this->revealIdentity;

        return [
            'id' => $submission->id,
            'code' => $submission->code,
            'status' => $submission->status,
            'scope' => $submission->scope,
            'no_kk_masked' => self::mask($submission->no_kk),
            ...($reveal ? ['no_kk' => $submission->no_kk] : []),
            // KK sudah ada di data induk: anggota masuk ke KK itu.
            'family_exists' => $this->flags['family_exists'] ?? null,
            'family_id' => $submission->family_id,
            'family_address' => $submission->family_address,
            'area' => [
                'rt_id' => $submission->rt_id,
                'rt' => $rt?->number,
                'rw' => $rt?->rw?->number,
                'hamlet' => $rt?->rw?->hamlet?->name,
            ],
            'residency_type' => $submission->residency_type,
            'origin_region' => $submission->origin_region,
            'phone_masked' => self::mask($submission->phone),
            ...($reveal ? ['phone' => $submission->phone] : []),
            'has_kk_photo' => $submission->kk_photo_path !== null,
            'has_face_photo' => $submission->face_photo_path !== null,
            'members' => $submission->members->map(fn (CitizenDataSubmissionMember $member): array => [
                'id' => $member->id,
                'nik_masked' => self::mask($member->nik),
                ...($reveal ? ['nik' => $member->nik] : []),
                'name' => $member->name,
                'place_of_birth' => $member->place_of_birth,
                'date_of_birth' => $member->date_of_birth?->toDateString(),
                'gender' => $member->gender,
                'religion' => $member->religion,
                'marital_status' => $member->marital_status,
                'marital_status_label' => CitizenLabels::MARITAL_STATUS[$member->marital_status] ?? null,
                'last_education' => $member->last_education,
                'family_role' => $member->family_role,
                'occupation' => $member->occupation?->name,
                'father_name_text' => $member->father_name_text,
                'mother_name_text' => $member->mother_name_text,
                'is_applicant' => $member->is_applicant,
                'has_ktp_photo' => $member->ktp_photo_path !== null,
                'registered' => $this->flags['registered'][$member->id] ?? null,
                'citizen_id' => $member->citizen_id,
            ])->values(),
            'decided_by' => $submission->decider?->name,
            'decided_at' => $submission->decided_at,
            'decision_notes' => $submission->decision_notes,
            'purge_at' => $submission->purgeAt(),
            'created_at' => $submission->created_at,
        ];
    }

    private static function mask(?string $value): ?string
    {
        return $value === null ? null : str_repeat('*', max(strlen($value) - 4, 0)).substr($value, -4);
    }
}
