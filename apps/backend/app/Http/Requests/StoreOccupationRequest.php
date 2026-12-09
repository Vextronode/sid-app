<?php

namespace App\Http\Requests;

use App\Support\PopulationScope;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Symfony\Component\HttpKernel\Exception\HttpException;

class StoreOccupationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return PopulationScope::canManage($this->user());
    }

    protected function failedAuthorization(): void
    {
        throw new HttpException(403, 'Hanya '.PopulationScope::managerLabel().' yang berwenang.');
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('name'))) {
            $this->merge(['name' => trim($this->input('name'))]);
        }
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'Nama pekerjaan wajib diisi.',
        ];
    }
}
