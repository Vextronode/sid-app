<?php

namespace App\Http\Requests;

use App\Support\PopulationScope;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreHamletRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return PopulationScope::canManage($this->user());
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'name' => 'required|string|max:255',
            'code' => [
                'required',
                'string',
                'max:50',
                Rule::unique('hamlets')->where(
                    fn ($query) => $query->where('village_id', $this->user()->village_id)
                ),
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'code.unique' => 'Kode dusun sudah digunakan',
        ];
    }
}
