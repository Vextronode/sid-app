<?php

namespace App\Http\Middleware;

use App\Services\AccountActivationService;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserIsActive
{
    /**
     * Endpoint yang terbuka untuk akun berakses terbatas (pendaftar online
     * yang belum diverifikasi): data akunnya sendiri, notifikasi, langganan
     * push, kanal realtime, dan status/ajukan ulang pendaftarannya. Selain
     * itu tertutup, termasuk profil warga dan KK: NIK saja belum membuktikan
     * pendaftar adalah pemilik data itu.
     */
    private const UNVERIFIED_PATHS = [
        'api/user',
        'api/notifications',
        'api/notifications/*',
        'api/push-subscriptions',
        'api/push-subscriptions/*',
        'api/broadcasting/auth',
        'api/account-registration/*',
    ];

    public function __construct(
        private readonly AccountActivationService $activation,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user || $user->is_active || $request->is('logout')) {
            return $next($request);
        }

        if ($this->activation->limitedAccess($user)) {
            if ($request->is(...self::UNVERIFIED_PATHS)) {
                return $next($request);
            }

            return new JsonResponse([
                'message' => 'Akun Anda belum diverifikasi petugas wilayah. Fitur ini terbuka setelah akun disetujui.',
                'code' => 'account_unverified',
            ], Response::HTTP_FORBIDDEN);
        }

        return new JsonResponse([
            'message' => $this->activation->loginBlockMessage($user) ?? 'Akun tidak aktif, hubungi administrator.',
            'code' => 'account_inactive',
        ], Response::HTTP_FORBIDDEN);
    }
}
