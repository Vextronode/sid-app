<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\IndexHealthConditionRequest;
use App\Http\Requests\StoreHealthConditionRequest;
use App\Http\Requests\UpdateHealthConditionRequest;
use App\Http\Resources\HealthConditionResource;
use App\Services\HealthConditionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Katalog Disabilitas & Penyakit (lihat HealthConditionService). */
class HealthConditionController extends Controller
{
    public function __construct(
        private readonly HealthConditionService $service,
    ) {}

    public function index(IndexHealthConditionRequest $request): JsonResponse
    {
        $conditions = $this->service->list($request->user(), $request->includeInactive());

        return response()->json(['data' => HealthConditionResource::collection($conditions)]);
    }

    public function store(StoreHealthConditionRequest $request): JsonResponse
    {
        $condition = $this->service->create($request->user(), $request->validated());

        return (new HealthConditionResource($condition))->response()->setStatusCode(201);
    }

    public function update(UpdateHealthConditionRequest $request, int $id): JsonResponse
    {
        $condition = $this->service->update($request->user(), $id, $request->validated());

        return (new HealthConditionResource($condition))->response();
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $this->service->delete($request->user(), $id);

        return response()->json(['message' => 'Disabilitas/penyakit berhasil dihapus.']);
    }
}
