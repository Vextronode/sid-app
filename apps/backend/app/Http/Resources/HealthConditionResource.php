<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class HealthConditionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'category' => $this->category,
            'name' => $this->name,
            'is_active' => $this->is_active,
            'sort_order' => $this->sort_order,
            // Hanya saat pengelola meminta include_inactive.
            'citizens_count' => $this->when(array_key_exists('citizens_count', $this->resource->getAttributes()), fn () => $this->citizens_count),
        ];
    }
}
