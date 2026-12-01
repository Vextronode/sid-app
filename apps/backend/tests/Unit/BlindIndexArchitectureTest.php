<?php

namespace Tests\Unit;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;

/**
 * NIK dan No KK hanya dicari lewat blind index berkunci (App\Support\BlindIndex).
 * SHA-256 tanpa kunci untuk identitas berstruktur bisa ditebak ulang dari
 * dump database, jadi `hash('sha256', ...)` di app/ hanya boleh muncul di
 * pengecualian yang terdaftar di bawah.
 */
class BlindIndexArchitectureTest extends TestCase
{
    /** Termasuk panggilan multi-baris (`hash(` lalu `'sha256',` di baris berikutnya). */
    private const PATTERN = '/(?<![\w$>:])hash\s*\(\s*[\'"]sha256[\'"]/i';

    /** @var array<string, int> path relatif dari app/ => jumlah yang diizinkan */
    private const ALLOWED = [
        // Peralihan sekali jalan: mencocokkan target_nik_hash saksi lama (SHA-256) dengan NIK asalnya.
        'Console/Commands/BlindIndex/BlindIndexRehashCommand.php' => 1,
        // Hash token klaim pengajuan data penduduk (token acak), bukan NIK/No KK.
        'Models/CitizenDataSubmission.php' => 1,
        // Hash token klaim reset kata sandi (token acak), bukan NIK/No KK.
        'Models/PasswordResetRequest.php' => 1,
    ];

    public function test_app_has_no_unkeyed_sha256_outside_the_allowed_exceptions(): void
    {
        $app = dirname(__DIR__, 2).DIRECTORY_SEPARATOR.'app';
        $found = [];

        foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($app)) as $file) {
            if ($file->getExtension() !== 'php') {
                continue;
            }

            $count = preg_match_all(self::PATTERN, (string) file_get_contents($file->getPathname()));

            if ($count > 0) {
                $relative = str_replace('\\', '/', substr($file->getPathname(), strlen($app) + 1));
                $found[$relative] = $count;
            }
        }

        ksort($found);

        $this->assertSame(self::ALLOWED, $found, 'Cari NIK/No KK lewat BlindIndex (Citizen::whereNik, Family::whereNoKk), bukan SHA-256 tanpa kunci.');
    }

    public static function snippets(): array
    {
        return [
            'satu baris' => ["hash('sha256', \$nik)", true],
            'kutip ganda' => ['hash("sha256", $nik)', true],
            'multi-baris' => ["hash(\n    'sha256',\n    \$family->no_kk\n)", true],
            'huruf besar' => ["hash('SHA256', \$nik)", true],
            'hmac' => ["hash_hmac('sha256', \$nik, \$key)", false],
            'hkdf' => ["hash_hkdf('sha256', \$key, 32)", false],
            'algoritma lain' => ["hash('xxh128', \$file)", false],
            'metode bernama hash' => ["\$hasher->hash('sha256', \$value)", false],
        ];
    }

    #[DataProvider('snippets')]
    public function test_detector_recognizes_unkeyed_sha256_calls(string $code, bool $expected): void
    {
        $this->assertSame($expected, preg_match(self::PATTERN, $code) === 1);
    }
}
