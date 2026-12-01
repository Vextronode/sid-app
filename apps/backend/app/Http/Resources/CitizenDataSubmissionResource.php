<?php

namespace App\Http\Resources;

use App\Models\CitizenDataSubmission;
use App\Models\CitizenDataSubmissionMember;
use App\Services\CitizenDataSubmissionService;
use App\Support\CitizenLabels;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Pengajuan data penduduk untuk pemeriksa (Staf SIDUTama/Kasi
 * Pemerintahan). NIK dan No KK utuh: petugas ini yang memasukkannya ke data
 * induk penduduk. `registered` menandai NIK yang sudah terdata.
 *
 * @property CitizenDataSubmission $resource
 */
class CitizenDataSubmissionResource extends JsonResource
{
    public function __construct(
        CitizenDataSubmission $resource,
        private readonly CitizenDataSubmissionService $service,
    ) {
        parent::__construct($resource);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $submission = $this->resource;
        $pending = $submission->isPending();
        $rt = $submission->rt;

        return [
            'id' => $submission->id,
            'code' => $submission->code,
            'status' => $submission->status,
            'scope' => $submission->scope,
            'no_kk' => $submission->no_kk,
            // KK sudah ada di data induk: anggota masuk ke KK itu.
            'family_exists' => $pending ? $this->service->familyExists($submission) : null,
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
            'phone' => $submission->phone,
            'has_kk_photo' => $submission->kk_photo_path !== null,
            'has_face_photo' => $submission->face_photo_path !== null,
            'members' => $submission->members->map(fn (CitizenDataSubmissionMember $member): array => [
                'id' => $member->id,
                'nik' => $member->nik,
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
                'registered' => $pending ? $this->service->isRegistered($member) : null,
                'citizen_id' => $member->citizen_id,
            ])->values(),
            'decided_by' => $submission->decider?->name,
            'decided_at' => $submission->decided_at,
            'decision_notes' => $submission->decision_notes,
            'created_at' => $submission->created_at,
        ];
    }
}
