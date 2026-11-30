<?php

namespace App\Support;

use InvalidArgumentException;
use RuntimeException;

/**
 * Blind index berkunci (HMAC-SHA256) untuk kolom terenkripsi yang perlu
 * dicari: NIK, prefix NIK, dan No KK. Kunci turunan (HKDF) per jenis
 * index membuat index NIK penuh, prefix NIK, dan No KK tidak bisa
 * dicocokkan satu sama lain.
 *
 * Kunci induk (BLIND_INDEX_KEY) terpisah dari APP_KEY dan tidak pernah
 * disimpan di database. Mengubah kunci, label, atau cara penurunan kunci
 * membuat semua index tersimpan tidak cocok lagi, jadi perubahan seperti
 * itu wajib diikuti penghitungan ulang index.
 */
final class BlindIndex
{
    /** Panjang prefix NIK yang punya index: kode kecamatan, dan kode wilayah + tanggal lahir. */
    public const NIK_PREFIX_LENGTHS = [6, 12];

    private const KEY_BYTES = 32;

    private const KEY_PREFIX = 'base64:';

    /** @var array<string, string> Kunci turunan per label, dihitung sekali. */
    private array $keys = [];

    /**
     * @param  string  $masterKey  kunci induk mentah (32 byte, bukan base64)
     * @param  int|null  $prefixBits  panjang index prefix NIK dalam bit; null = tidak dipotong
     */
    public function __construct(
        #[\SensitiveParameter] private readonly string $masterKey,
        private readonly ?int $prefixBits = null,
    ) {
        if (strlen($masterKey) !== self::KEY_BYTES) {
            throw new InvalidArgumentException('Kunci blind index harus 32 byte.');
        }

        if ($prefixBits !== null && ! self::isValidPrefixBits($prefixBits)) {
            throw new InvalidArgumentException('Panjang prefix blind index harus kelipatan 4 antara 4 dan 256 bit.');
        }
    }

    /**
     * Membuat instance dari nilai `config/blind_index.php`. Galatnya
     * menyebut variabel env yang harus diperbaiki, tanpa memuat nilainya.
     *
     * @throws RuntimeException bila kunci kosong atau salah format, atau prefix_bits tidak valid
     */
    public static function fromConfig(#[\SensitiveParameter] ?string $key, mixed $prefixBits = null): self
    {
        if ($key === null || trim($key) === '') {
            throw new RuntimeException(
                'BLIND_INDEX_KEY belum diatur. Buat kunci dengan `php artisan blind-index:key`, '
                .'lalu isi di env (terpisah dari APP_KEY).'
            );
        }

        $decoded = str_starts_with($key, self::KEY_PREFIX)
            ? base64_decode(substr($key, strlen(self::KEY_PREFIX)), true)
            : false;

        if ($decoded === false || strlen($decoded) !== self::KEY_BYTES) {
            throw new RuntimeException(
                'BLIND_INDEX_KEY harus berformat base64:... dan berisi 32 byte. '
                .'Buat kunci dengan `php artisan blind-index:key`.'
            );
        }

        return new self($decoded, self::parsePrefixBits($prefixBits));
    }

    /** Kunci induk baru berformat `base64:...`, untuk diisi ke BLIND_INDEX_KEY. */
    public static function generateKey(): string
    {
        return self::KEY_PREFIX.base64_encode(random_bytes(self::KEY_BYTES));
    }

    /** Index NIK lengkap (16 digit). Tidak pernah dipotong karena dipakai unique constraint. */
    public function nik(string $nik): string
    {
        return $this->compute('nik:full', self::digits($nik, 16, 16));
    }

    /**
     * Index prefix NIK: 6 digit (kode kecamatan) atau 12 digit (kode
     * wilayah + tanggal lahir). Input boleh lebih panjang dari prefix,
     * sampai 16 digit; hanya `$length` digit pertama yang di-hash.
     * Bila `prefix_bits` diatur, hasilnya dipotong, sehingga hasil
     * pencarian menjadi kandidat yang dicocokkan ulang setelah dekripsi.
     */
    public function nikPrefix(string $digits, int $length): string
    {
        if (! in_array($length, self::NIK_PREFIX_LENGTHS, true)) {
            throw new InvalidArgumentException('Panjang prefix NIK harus 6 atau 12 digit.');
        }

        $index = $this->compute("nik:prefix{$length}", substr(self::digits($digits, $length, 16), 0, $length));

        return $this->prefixBits === null ? $index : substr($index, 0, intdiv($this->prefixBits, 4));
    }

    /**
     * Apakah index prefix NIK dipotong (prefix_bits di bawah 256). Bila ya,
     * hasil pencarian prefix hanyalah kandidat yang harus dicocokkan ulang.
     */
    public function truncatesPrefix(): bool
    {
        return $this->prefixBits !== null && $this->prefixBits < 256;
    }

    /** Index No KK lengkap (16 digit). Tidak pernah dipotong. */
    public function noKk(string $noKk): string
    {
        return $this->compute('no_kk:full', self::digits($noKk, 16, 16));
    }

    /**
     * Kunci rate limiter dari input NIK mentah. Input apa pun diterima
     * (termasuk kosong atau bukan digit) karena dihitung sebelum validasi.
     */
    public function rateLimitKey(string $input): string
    {
        return $this->compute('ratelimit', $input);
    }

    private function compute(string $label, string $value): string
    {
        $key = $this->keys[$label] ??= hash_hkdf('sha256', $this->masterKey, self::KEY_BYTES, "sid:bidx:v1:{$label}");

        return hash_hmac('sha256', $value, $key);
    }

    /** Hanya digit ASCII dengan panjang yang tepat; spasi, baris baru, atau tanda lain ditolak. */
    private static function digits(string $value, int $min, int $max): string
    {
        if (! preg_match('/\A[0-9]{'.$min.','.$max.'}\z/', $value)) {
            throw new InvalidArgumentException('Nilai blind index harus berupa digit dengan panjang yang sesuai.');
        }

        return $value;
    }

    private static function parsePrefixBits(mixed $value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }

        $bits = match (true) {
            is_int($value) => $value,
            is_string($value) && ctype_digit($value) => (int) $value,
            default => null,
        };

        if ($bits === null || ! self::isValidPrefixBits($bits)) {
            throw new RuntimeException('BLIND_INDEX_PREFIX_BITS harus kelipatan 4 antara 4 dan 256, atau dikosongkan.');
        }

        return $bits;
    }

    private static function isValidPrefixBits(int $bits): bool
    {
        return $bits >= 4 && $bits <= 256 && $bits % 4 === 0;
    }
}
