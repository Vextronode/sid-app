<?php

namespace App\Http\Requests;

use App\Enums\UserRole;
use App\Support\PopulationScope;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Symfony\Component\HttpKernel\Exception\HttpException;

class DestroyRwRequest extends FormRequest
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
        return [];
    }

    protected function failedAuthorization(): void
    {
        throw new HttpException(
            403,
            'Hanya '.UserRole::stafSidLabel().' yang berwenang menghapus data RW.'
        );
    }
}
