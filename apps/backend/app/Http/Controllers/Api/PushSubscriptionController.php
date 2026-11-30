<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\DestroyPushSubscriptionRequest;
use App\Http\Requests\StorePushSubscriptionRequest;
use App\Services\PushSubscriptionService;

class PushSubscriptionController extends Controller
{
    public function __construct(
        protected PushSubscriptionService $pushSubscriptionService
    ) {}

    /**
     * Kunci publik VAPID untuk PushManager.subscribe() di browser. Dibaca saat
     * runtime (bukan saat build) karena image sid-web dibangun sekali tanpa env
     * per lingkungan. `null` = push belum dikonfigurasi di server.
     */
    public function config()
    {
        return response()->json([
            'data' => ['public_key' => config('webpush.vapid.public_key') ?: null],
        ]);
    }

    public function store(StorePushSubscriptionRequest $request)
    {
        $this->pushSubscriptionService->subscribe($request->user(), $request->validated(), $request->userAgent());

        return response()->json([
            'message' => 'Langganan push notification berhasil disimpan.',
        ], 201);
    }

    public function destroy(DestroyPushSubscriptionRequest $request)
    {
        $this->pushSubscriptionService->unsubscribe($request->user(), $request->validated()['endpoint']);

        return response()->json([
            'message' => 'Langganan push notification berhasil dihapus.',
        ]);
    }
}
