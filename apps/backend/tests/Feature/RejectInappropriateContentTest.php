<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class RejectInappropriateContentTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Route::middleware('api')->group(function () {
            Route::match(['get', 'post', 'patch'], '/api/_content-filter', fn () => ['ok' => true]);
            Route::post('/api/integrations/v1/_content-filter', fn () => ['ok' => true]);
        });
    }

    public function test_blocked_word_is_rejected_with_field_errors(): void
    {
        $this->postJson('/api/_content-filter', [
            'name' => 'Budi Bangsat',
            'address' => 'Jl. Merdeka',
        ])
            ->assertStatus(422)
            ->assertJsonPath('code', 'inappropriate_content')
            ->assertJsonPath('message', 'Kata "bangsat" tidak boleh digunakan.')
            ->assertJsonPath('errors.name.0', 'Kata "bangsat" tidak boleh digunakan.')
            ->assertJsonMissingPath('errors.address');
    }

    public function test_nested_fields_and_emoji_are_checked(): void
    {
        $this->patchJson('/api/_content-filter', [
            'payload' => ['nama_usaha' => 'Warung 😀'],
        ])
            ->assertStatus(422)
            ->assertJsonPath('errors', ['payload.nama_usaha' => ['Isian tidak boleh mengandung emoji.']]);
    }

    public function test_clean_input_passes(): void
    {
        $this->postJson('/api/_content-filter', ['name' => 'Peternakan babi dan anjing'])
            ->assertOk();
    }

    public function test_passwords_get_requests_and_integration_api_are_not_checked(): void
    {
        $this->postJson('/api/_content-filter', [
            'password' => 'Bangsat123!',
            'password_confirmation' => 'Bangsat123!',
        ])->assertOk();

        $this->getJson('/api/_content-filter?search=bangsat')->assertOk();

        $this->postJson('/api/integrations/v1/_content-filter', ['notes' => 'bangsat 😀'])->assertOk();
    }
}
