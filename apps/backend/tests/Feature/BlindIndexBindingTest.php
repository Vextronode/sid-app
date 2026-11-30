<?php

namespace Tests\Feature;

use App\Support\BlindIndex;
use Illuminate\Support\Facades\Artisan;
use RuntimeException;
use Tests\TestCase;

class BlindIndexBindingTest extends TestCase
{
    private const NIK = '3201010101900001';

    /** Kunci tetap test di phpunit.xml ("sidutama-test-blind-index-key-32"). */
    private const TEST_KEY = 'base64:c2lkdXRhbWEtdGVzdC1ibGluZC1pbmRleC1rZXktMzI=';

    private function withoutKey(): void
    {
        config(['blind_index.key' => null]);
        $this->app->forgetInstance(BlindIndex::class);
    }

    public function test_container_resolves_a_singleton_from_config(): void
    {
        $this->assertSame(self::TEST_KEY, config('blind_index.key'));

        $index = $this->app->make(BlindIndex::class);

        $this->assertSame($index, $this->app->make(BlindIndex::class));
        $this->assertSame(BlindIndex::fromConfig(self::TEST_KEY)->nik(self::NIK), $index->nik(self::NIK));
    }

    public function test_container_applies_configured_prefix_bits(): void
    {
        config(['blind_index.prefix_bits' => '16']);
        $this->app->forgetInstance(BlindIndex::class);

        $this->assertSame(4, strlen($this->app->make(BlindIndex::class)->nikPrefix(self::NIK, 6)));
    }

    public function test_missing_key_fails_with_clear_message_when_used(): void
    {
        $this->withoutKey();

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('BLIND_INDEX_KEY belum diatur.');

        $this->app->make(BlindIndex::class);
    }

    public function test_application_still_serves_requests_without_key(): void
    {
        $this->withoutKey();

        $this->get('/up')->assertOk();
    }

    public function test_key_command_prints_a_new_32_byte_key_without_needing_a_configured_key(): void
    {
        $this->withoutKey();

        $first = $this->generateKeyViaCommand();
        $second = $this->generateKeyViaCommand();

        $this->assertSame(32, strlen(base64_decode(substr($first, 7), true)));
        $this->assertNotSame($first, $second);
        $this->assertInstanceOf(BlindIndex::class, BlindIndex::fromConfig($first));
    }

    public function test_key_command_does_not_touch_the_env_file(): void
    {
        // Dibandingkan lewat checksum agar isi .env tidak pernah tercetak bila test gagal.
        $envFile = $this->app->environmentFilePath();
        $before = is_file($envFile) ? hash_file('xxh128', $envFile) : null;

        $this->artisan('blind-index:key')
            ->expectsOutputToContain('base64:')
            ->assertExitCode(0);

        $this->assertSame($before, is_file($envFile) ? hash_file('xxh128', $envFile) : null);
    }

    private function generateKeyViaCommand(): string
    {
        $this->assertSame(0, Artisan::call('blind-index:key'));
        // Akhir baris PHP_EOL: \r\n di Windows, \n di Linux (CI).
        $this->assertSame(1, preg_match('/^(base64:[A-Za-z0-9+\/]+={0,2})\r?$/m', Artisan::output(), $match));

        return $match[1];
    }
}
