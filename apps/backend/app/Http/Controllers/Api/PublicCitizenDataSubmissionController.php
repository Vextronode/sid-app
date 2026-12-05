<?php

namespace App\Http\Controllers\Api;

use App\Enums\FamilyRole;
use App\Enums\LastEducation;
use App\Enums\Religion;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreCitizenDataSubmissionRequest;
use App\Models\CitizenDataSubmission;
use App\Models\Occupation;
use App\Models\Rt;
use App\Services\CitizenDataSubmissionService;
use App\Support\CitizenLabels;
use BackedEnum;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Pengajuan data penduduk dari halaman publik (tanpa login): pilihan isian,
 * kirim pengajuan (menerima token klaim), dan cek status dengan token.
 */
class PublicCitizenDataSubmissionController extends Controller
{
    public function __construct(
        protected CitizenDataSubmissionService $service,
    ) {}

    /** Pilihan isian form: RT aktif (beserta RW/Dusun), pekerjaan, dan enum. */
    public function options(): JsonResponse
    {
        $rts = Rt::query()
            ->where('is_active', true)
            ->with('rw.hamlet')
            ->get()
            ->map(fn (Rt $rt): array => [
                'id' => $rt->id,
                'rt' => $rt->number,
                'rw' => $rt->rw?->number,
                'hamlet' => $rt->rw?->hamlet?->name,
            ])
            ->sortBy(fn (array $rt): string => sprintf('%s|%s|%s', $rt['hamlet'], $rt['rw'], $rt['rt']))
            ->values();

        return response()->json([
            'data' => [
                'rts' => $rts,
                'occupations' => Occupation::query()->where('is_active', true)->orderBy('sort_order')->orderBy('name')->get(['id', 'name']),
                'religions' => $this->labelOptions(CitizenLabels::RELIGION, Religion::cases()),
                'last_educations' => $this->labelOptions(CitizenLabels::LAST_EDUCATION, LastEducation::cases()),
                'family_roles' => array_map(
                    fn (FamilyRole $role): array => ['value' => $role->value, 'label' => $role->label()],
                    FamilyRole::cases(),
                ),
                'marital_statuses' => $this->labelOptions(CitizenLabels::MARITAL_STATUS),
                'max_members' => CitizenDataSubmission::MAX_MEMBERS,
            ],
        ]);
    }

    public function store(StoreCitizenDataSubmissionRequest $request): JsonResponse
    {
        $ktp = [];
        foreach (array_keys($request->input('members', [])) as $index) {
            if ($file = $request->file("members.{$index}.ktp_photo")) {
                $ktp[$index] = $file;
            }
        }

        $data = $request->safe()->except(['kk_photo', 'face_photo']);
        $data['members'] = array_map(
            fn (array $member): array => collect($member)->except('ktp_photo')->all(),
            $data['members'],
        );

        $result = $this->service->submit($data, [
            'kk' => $request->file('kk_photo'),
            'face' => $request->file('face_photo'),
            'ktp' => $ktp,
        ], $request->ip());

        return response()->json([
            'message' => 'Pengajuan data terkirim dan menunggu pemeriksaan petugas desa. Simpan kode pengajuan untuk memantau statusnya.',
            'token' => $result['token'],
            'data' => $this->status($result['submission']),
        ], 201);
    }

    public function showStatus(Request $request): JsonResponse
    {
        // Perangkat pengaju memakai token klaim yang tersimpan; perangkat lain
        // memakai kode pengajuan + No KK.
        $validated = $request->validate([
            'token' => ['required_without:code', 'nullable', 'string', 'size:64'],
            'code' => ['required_without:token', 'nullable', 'string', 'max:20'],
            'no_kk' => ['required_with:code', 'nullable', 'digits:16'],
        ], [
            'code.required_without' => 'Isi kode pengajuan.',
            'no_kk.required_with' => 'Isi No KK yang diajukan.',
            'no_kk.digits' => 'No KK harus 16 digit angka.',
        ]);

        $submission = ($validated['token'] ?? null)
            ? $this->service->findByToken($validated['token'])
            : $this->service->findByCode($validated['code'], $validated['no_kk']);

        return response()->json(['data' => $this->status($submission)]);
    }

    /**
     * Status untuk pengaju: tanpa NIK/No KK, cukup nama anggota.
     *
     * @return array<string, mixed>
     */
    private function status(CitizenDataSubmission $submission): array
    {
        return [
            'code' => $submission->code,
            'status' => $submission->status,
            'scope' => $submission->scope,
            'members' => $submission->members()->pluck('name'),
            'notes' => $submission->status === CitizenDataSubmission::STATUS_REJECTED ? $submission->decision_notes : null,
            'submitted_at' => $submission->created_at,
            'decided_at' => $submission->decided_at,
            // Sesudah tanggal ini pengajuan dan datanya dihapus dari sistem.
            'purge_at' => $submission->purgeAt(),
        ];
    }

    /**
     * Pilihan dari label CitizenLabels; bila enum diberikan, hanya nilai
     * yang ada di enum (yang diterima validasi).
     *
     * @param  array<string, string>  $labels
     * @param  array<int, BackedEnum>|null  $cases
     * @return array<int, array{value: string, label: string}>
     */
    private function labelOptions(array $labels, ?array $cases = null): array
    {
        $values = $cases === null
            ? array_keys($labels)
            : array_map(fn (BackedEnum $case): string => (string) $case->value, $cases);

        return array_map(fn (string $value): array => [
            'value' => $value,
            'label' => $labels[$value] ?? ucwords(str_replace('_', ' ', $value)),
        ], $values);
    }
}
