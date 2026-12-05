<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CitizenDataSubmissionResource;
use App\Models\CitizenDataSubmission;
use App\Models\CitizenDataSubmissionMember;
use App\Services\CitizenDataSubmissionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Pemeriksaan pengajuan data penduduk oleh Staf SIDUTama dan Kasi
 * Pemerintahan. Wewenang dan desa diperiksa CitizenDataSubmissionService.
 */
class CitizenDataSubmissionController extends Controller
{
    public function __construct(
        protected CitizenDataSubmissionService $service,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in([
                CitizenDataSubmission::STATUS_PENDING,
                CitizenDataSubmission::STATUS_APPROVED,
                CitizenDataSubmission::STATUS_REJECTED,
            ])],
            'code' => ['nullable', 'string', 'max:20'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $submissions = $this->service->paginateFor($request->user(), $filters);
        $flags = $this->service->reviewFlags($submissions->getCollection());

        return response()->json([
            'data' => $submissions->getCollection()->map(
                fn (CitizenDataSubmission $submission) => new CitizenDataSubmissionResource($submission, $flags[$submission->id]),
            ),
            'meta' => [
                'current_page' => $submissions->currentPage(),
                'per_page' => $submissions->perPage(),
                'total' => $submissions->total(),
                'last_page' => $submissions->lastPage(),
                // Masa simpan pengajuan yang sudah diputuskan (0 = tidak dihapus).
                'retention_days' => CitizenDataSubmission::retentionDays(),
            ],
        ]);
    }

    public function show(Request $request, CitizenDataSubmission $citizenDataSubmission): CitizenDataSubmissionResource
    {
        $submission = $this->service->find($request->user(), $citizenDataSubmission);

        return new CitizenDataSubmissionResource($submission, $this->service->reviewFlags([$submission])[$submission->id], revealIdentity: true);
    }

    public function photo(Request $request, CitizenDataSubmission $citizenDataSubmission, string $kind): StreamedResponse
    {
        return $this->service->photo($request->user(), $citizenDataSubmission, $kind);
    }

    public function memberPhoto(Request $request, CitizenDataSubmission $citizenDataSubmission, CitizenDataSubmissionMember $member): StreamedResponse
    {
        return $this->service->photo($request->user(), $citizenDataSubmission, 'ktp', $member);
    }

    public function approve(Request $request, CitizenDataSubmission $citizenDataSubmission): JsonResponse
    {
        $this->service->approve($request->user(), $citizenDataSubmission);

        return response()->json(['message' => 'Pengajuan disetujui. Data warga sudah masuk ke data induk penduduk.']);
    }

    public function reject(Request $request, CitizenDataSubmission $citizenDataSubmission): JsonResponse
    {
        $validated = $request->validate([
            'notes' => ['required', 'string', 'min:5', 'max:500'],
        ], [
            'notes.required' => 'Catatan penolakan wajib diisi.',
            'notes.min' => 'Catatan penolakan minimal 5 karakter.',
            'notes.max' => 'Catatan penolakan maksimal 500 karakter.',
        ]);

        $this->service->reject($request->user(), $citizenDataSubmission, $validated['notes']);

        return response()->json(['message' => 'Pengajuan data penduduk ditolak.']);
    }
}
