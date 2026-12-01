<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReapplyAccountRegistrationRequest;
use App\Services\AccountActivationService;
use Illuminate\Http\JsonResponse;

/**
 * Pendaftaran akun milik warga yang sedang login dengan akses terbatas
 * (belum diverifikasi). Statusnya dibaca dari GET /user
 * (account_verification); di sini hanya ajukan ulang setelah ditolak.
 */
class OwnAccountRegistrationController extends Controller
{
    public function __construct(
        protected AccountActivationService $activation,
    ) {}

    public function reapply(ReapplyAccountRegistrationRequest $request): JsonResponse
    {
        $this->activation->reapply($request->user(), $request->file('photo'));

        return response()->json([
            'message' => 'Pendaftaran diajukan ulang dan menunggu verifikasi petugas wilayah.',
            'data' => $this->activation->verificationState($request->user()),
        ], 201);
    }
}
