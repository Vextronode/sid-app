<?php

namespace Tests\Unit;

use App\Support\ContentFilter;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ContentFilterTest extends TestCase
{
    /**
     * @return array<string, array{string, string}>
     */
    public static function blockedTexts(): array
    {
        return [
            'kata utuh' => ['Dasar bangsat', 'bangsat'],
            'huruf besar' => ['BANGSAT', 'bangsat'],
            'angka pengganti' => ['b4ngs4t', 'bangsat'],
            'simbol pengganti' => ['b@ngs@t', 'bangsat'],
            'huruf berulang' => ['goblokkkk', 'goblok'],
            'akhiran' => ['kontolnya', 'kontol'],
            'diapit tanda baca' => ['nama:jancok!', 'jancok'],
            'bahasa inggris' => ['what the fuck', 'fuck'],
            'di samping uuid' => ['dasar tai 019a1b2c-3d4e-74a1-8b11-0123456789ab', 'tai'],
        ];
    }

    #[DataProvider('blockedTexts')]
    public function test_blocked_words_are_detected(string $text, string $word): void
    {
        $this->assertSame($word, (new ContentFilter)->blockedWord($text));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function cleanTexts(): array
    {
        return [
            'nama hewan' => ['Peternakan anjing, monyet, dan babi'],
            'jenis kelamin' => ['Jenis kelamin: laki-laki'],
            'kata yang memuat kata terlarang' => ['Perekonomian desa dan kue pukis'],
            'tailor' => ['Jasa tailor dan taiwan'],
            'nik dan telepon' => ['3218031507850001 / 081234567890'],
            'nama biasa' => ['Siti Nurhaliza'],
            // Segmen heks UUID tidak boleh terbaca sebagai kata: 7aa1 -> tai.
            'uuid' => ['9d3f2b1e-7aa1-4c2e-8b11-0123456789ab'],
            // UUIDv7 di dalam teks lain: segmen versi 74a1 -> tai.
            'uuid di dalam teks' => ['private-App.Models.User.019a1b2c-3d4e-74a1-8b11-0123456789ab'],
        ];
    }

    #[DataProvider('cleanTexts')]
    public function test_clean_texts_pass(string $text): void
    {
        $this->assertNull((new ContentFilter)->violation($text));
    }

    public function test_emoji_is_rejected(): void
    {
        $filter = new ContentFilter;

        $this->assertSame('Isian tidak boleh mengandung emoji.', $filter->violation('Budi 😀'));
        $this->assertSame('Isian tidak boleh mengandung emoji.', $filter->violation('Toko ❤'));
        $this->assertSame('Isian tidak boleh mengandung emoji.', $filter->violation('🇮🇩'));
    }

    public function test_violation_names_the_blocked_word(): void
    {
        $this->assertSame('Kata "bangsat" tidak boleh digunakan.', (new ContentFilter)->violation('B4NGSAT'));
    }
}
