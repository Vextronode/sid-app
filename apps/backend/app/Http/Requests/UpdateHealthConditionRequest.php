<?php

namespace App\Http\Requests;

use App\Enums\HealthConditionCategory;
use App\Support\PopulationScope;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpKernel\Exception\HttpException;

class UpdateHealthConditionRequest extends FormRequest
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
            'category' => ['sometimes', Rule::enum(HealthConditionCategory::class)],
            'name' => ['sometimes', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0'],
        ];
    }

    public function messages(): array
    {
        return [
            'category.required' => 'Kategori wajib dipilih.',
            'name.required' => 'Nama disabilitas/penyakit wajib diisi.',
        ];
    }

    public function attributes(): array
    {
        return ['category' => 'kategori', 'name' => 'nama'];
    }
}
