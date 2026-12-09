<?php

namespace App\Http\Requests;

use App\Support\PopulationScope;
use Illuminate\Foundation\Http\FormRequest;

class IndexHealthConditionRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        if ($this->query->has('include_inactive')) {
            $value = $this->query('include_inactive');
            $parsed = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            $this->merge(['include_inactive' => $parsed ?? $value]);
        }
    }

    /**
     * Semua pengguna desa boleh membaca item aktif (form warga, filter Data
     * Penduduk); hanya pengelola Data Penduduk yang melihat item nonaktif
     * dan jumlah pemakainya.
     */
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function includeInactive(): bool
    {
        return PopulationScope::canManage($this->user()) && $this->boolean('include_inactive');
    }

    public function rules(): array
    {
        return [
            'include_inactive' => ['sometimes', 'boolean'],
        ];
    }
}
