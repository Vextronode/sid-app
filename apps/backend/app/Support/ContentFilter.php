<?php

namespace App\Support;

use Illuminate\Support\Str;

/**
 * Mendeteksi kata kasar dan emoji dalam teks isian. Daftar kata dan aturan
 * pencocokannya ada di config/content_filter.php.
 */
class ContentFilter
{
    // Emoji (termasuk bendera, yang tersusun dari pasangan regional indicator).
    private const EMOJI_PATTERN = '/[\p{Extended_Pictographic}\x{1F1E6}-\x{1F1FF}]/u';

    // UUID di dalam teks lain (mis. nama channel `private-App.Models.User.{uuid}`).
    private const UUID_PATTERN = '/[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/i';

    private const LEET_MAP = [
        '0' => 'o', '1' => 'i', '3' => 'e', '4' => 'a', '5' => 's', '7' => 't',
        '@' => 'a', '$' => 's',
    ];

    /** @var array<string, string>|null kata ternormalisasi => kata asli */
    private ?array $blocked = null;

    /**
     * Pesan penolakan untuk teks ini, atau null bila teksnya bersih.
     */
    public function violation(string $text): ?string
    {
        // UUID adalah ID acak (mis. kepala_baru, citizen_id), bukan ketikan
        // warga. Huruf heksnya bisa terbaca sebagai kata setelah angka
        // pengganti dinormalkan: segmen "7aa1" menjadi "tai". Id UUIDv7
        // selalu punya segmen "7xxx", jadi UUID di dalam teks lain juga
        // dibuang sebelum diperiksa.
        if (Str::isUuid($text)) {
            return null;
        }

        if (preg_match(self::EMOJI_PATTERN, $text) === 1) {
            return 'Isian tidak boleh mengandung emoji.';
        }

        $word = $this->blockedWord(preg_replace(self::UUID_PATTERN, ' ', $text) ?? $text);

        return $word === null ? null : "Kata \"{$word}\" tidak boleh digunakan.";
    }

    /**
     * Kata terlarang pertama di teks (dalam bentuk di daftar), atau null.
     */
    public function blockedWord(string $text): ?string
    {
        $blocked = $this->blocked();
        $suffixes = config('content_filter.suffixes', []);

        foreach (preg_split('/[^\p{L}\p{N}@$]+/u', mb_strtolower($text), -1, PREG_SPLIT_NO_EMPTY) as $token) {
            // Token tanpa huruf (NIK, nomor telepon, tanggal) tidak mungkin
            // berisi kata, dan angkanya tidak boleh dibaca sebagai huruf.
            if (preg_match('/\p{L}/u', $token) !== 1) {
                continue;
            }

            $normalized = $this->normalize($token);

            if (isset($blocked[$normalized])) {
                return $blocked[$normalized];
            }

            foreach ($suffixes as $suffix) {
                if (str_ends_with($normalized, $suffix)) {
                    $stem = substr($normalized, 0, -strlen($suffix));

                    if (isset($blocked[$stem])) {
                        return $blocked[$stem];
                    }
                }
            }
        }

        return null;
    }

    /**
     * @return array<string, string>
     */
    private function blocked(): array
    {
        if ($this->blocked === null) {
            $this->blocked = [];

            foreach (config('content_filter.blocked_words', []) as $word) {
                $this->blocked[$this->normalize(mb_strtolower($word))] = $word;
            }
        }

        return $this->blocked;
    }

    // b4ngs@aaat -> bangsat: angka/simbol pengganti huruf diganti, sisa
    // non-huruf dibuang, lalu huruf berulang diringkas menjadi satu.
    private function normalize(string $token): string
    {
        $letters = preg_replace('/[^\p{L}]+/u', '', strtr($token, self::LEET_MAP));

        return preg_replace('/(\p{L})\1+/u', '$1', $letters);
    }
}
