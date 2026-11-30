<?php

namespace Tests\Unit;

use App\Support\BlindIndex;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;

class BlindIndexTest extends TestCase
{
    /** Kunci mentah 32 byte, sama dengan kunci test di phpunit.xml. */
    private const KEY = 'sidutama-test-blind-index-key-32';

    private const OTHER_KEY = 'kunci-lain-untuk-test-blindindex';

    private const NIK = '3201010101900001';

    private function index(?int $prefixBits = null): BlindIndex
    {
        return new BlindIndex(self::KEY, $prefixBits);
    }

    public function test_index_is_deterministic_lowercase_hex(): void
    {
        $first = $this->index()->nik(self::NIK);

        $this->assertMatchesRegularExpression('/\A[0-9a-f]{64}\z/', $first);
        $this->assertSame($first, $this->index()->nik(self::NIK));
        $this->assertSame($first, (new BlindIndex(self::KEY))->nik(self::NIK));
    }

    /**
     * Nilai dihitung langsung dari hash_hkdf + hash_hmac dengan label
     * "sid:bidx:v1:<label>". Bila test ini gagal, semua index yang sudah
     * tersimpan tidak cocok lagi dan wajib dihitung ulang.
     */
    public function test_known_answer_vectors_lock_key_derivation(): void
    {
        $index = $this->index();

        $this->assertSame('4e772c4f74c021080dbe4e7b198625e5c3220876065756c41aef862b97cea5c9', $index->nik(self::NIK));
        $this->assertSame('34fce2c3cfb7cad69fea8f7b8ca7fffec97ce001eac30317c28d1190aa3306ae', $index->nikPrefix('320101', 6));
        $this->assertSame('037516d81b8c6e03574a188f36b2f45f8d4c8ab38b9ff51bc7fef9e0f8508c04', $index->nikPrefix('320101010190', 12));
        $this->assertSame('730e7e966ee5092a77768f548da4302d93063a9e8f6672a4d7a1eaf22ce8ed5a', $index->noKk(self::NIK));
        $this->assertSame('6e19ac662788860a8de9c22ea32f05aca672741a10ff52699d0ecb4de5f07367', $index->rateLimitKey(self::NIK));
    }

    public function test_index_is_keyed_not_plain_sha256(): void
    {
        $this->assertNotSame(hash('sha256', self::NIK), $this->index()->nik(self::NIK));
    }

    public function test_each_label_gives_a_different_value_for_the_same_input(): void
    {
        $index = $this->index();

        $values = [
            $index->nik(self::NIK),
            $index->noKk(self::NIK),
            $index->nikPrefix(self::NIK, 6),
            $index->nikPrefix(self::NIK, 12),
            $index->rateLimitKey(self::NIK),
        ];

        $this->assertCount(5, array_unique($values));
    }

    public function test_different_keys_give_different_values(): void
    {
        $index = $this->index();
        $other = new BlindIndex(self::OTHER_KEY);

        $this->assertNotSame($index->nik(self::NIK), $other->nik(self::NIK));
        $this->assertNotSame($index->noKk(self::NIK), $other->noKk(self::NIK));
        $this->assertNotSame($index->nikPrefix(self::NIK, 6), $other->nikPrefix(self::NIK, 6));
        $this->assertNotSame($index->nikPrefix(self::NIK, 12), $other->nikPrefix(self::NIK, 12));
        $this->assertNotSame($index->rateLimitKey(self::NIK), $other->rateLimitKey(self::NIK));
    }

    public function test_prefix_uses_only_the_leading_digits(): void
    {
        $index = $this->index();

        $this->assertSame($index->nikPrefix('320101', 6), $index->nikPrefix(self::NIK, 6));
        $this->assertSame($index->nikPrefix('320101010190', 12), $index->nikPrefix('3201010101900', 12));
        $this->assertSame($index->nikPrefix('320101010190', 12), $index->nikPrefix(self::NIK, 12));
        $this->assertNotSame($index->nikPrefix('320101', 6), $index->nikPrefix('320102', 6));
    }

    public static function invalidFullValues(): array
    {
        return [
            'kosong' => [''],
            '15 digit' => ['320101010190000'],
            '17 digit' => ['32010101019000011'],
            'ada huruf' => ['320101010190000a'],
            'spasi di depan' => [' 3201010101900001'],
            'baris baru di akhir' => ["3201010101900001\n"],
            'tanda hubung' => ['3201-01010190000'],
            'digit non-ASCII' => ['٣٢٠١٠١٠١٠١٩٠٠٠٠١'],
        ];
    }

    #[DataProvider('invalidFullValues')]
    public function test_nik_rejects_invalid_input(string $value): void
    {
        $this->expectException(InvalidArgumentException::class);

        $this->index()->nik($value);
    }

    #[DataProvider('invalidFullValues')]
    public function test_no_kk_rejects_invalid_input(string $value): void
    {
        $this->expectException(InvalidArgumentException::class);

        $this->index()->noKk($value);
    }

    public static function invalidPrefixInputs(): array
    {
        return [
            '5 digit untuk prefix 6' => ['32010', 6],
            '11 digit untuk prefix 12' => ['32010101019', 12],
            '17 digit' => ['32010101019000011', 6],
            'ada huruf' => ['32010a', 6],
            'baris baru di akhir' => ["320101\n", 6],
            'panjang prefix 8' => [self::NIK, 8],
            'panjang prefix 16' => [self::NIK, 16],
        ];
    }

    #[DataProvider('invalidPrefixInputs')]
    public function test_nik_prefix_rejects_invalid_input(string $value, int $length): void
    {
        $this->expectException(InvalidArgumentException::class);

        $this->index()->nikPrefix($value, $length);
    }

    public function test_rate_limit_key_accepts_any_raw_input(): void
    {
        $index = $this->index();

        $this->assertMatchesRegularExpression('/\A[0-9a-f]{64}\z/', $index->rateLimitKey(''));
        $this->assertMatchesRegularExpression('/\A[0-9a-f]{64}\z/', $index->rateLimitKey('bukan nik'));
        $this->assertNotSame($index->rateLimitKey(''), $index->rateLimitKey('bukan nik'));
    }

    public static function prefixBits(): array
    {
        return [[4], [8], [16], [24], [32], [128], [256]];
    }

    #[DataProvider('prefixBits')]
    public function test_prefix_is_truncated_to_prefix_bits(int $bits): void
    {
        $full = $this->index();
        $truncated = $this->index($bits);

        foreach ([6, 12] as $length) {
            $value = $truncated->nikPrefix(self::NIK, $length);

            $this->assertSame($bits / 4, strlen($value));
            $this->assertStringStartsWith($value, $full->nikPrefix(self::NIK, $length));
        }
    }

    public function test_truncates_prefix_reports_whether_prefix_results_are_only_candidates(): void
    {
        $this->assertFalse($this->index()->truncatesPrefix());
        $this->assertFalse($this->index(256)->truncatesPrefix());
        $this->assertTrue($this->index(32)->truncatesPrefix());
    }

    public function test_full_indexes_are_never_truncated(): void
    {
        $full = $this->index();
        $truncated = $this->index(16);

        $this->assertSame($full->nik(self::NIK), $truncated->nik(self::NIK));
        $this->assertSame($full->noKk(self::NIK), $truncated->noKk(self::NIK));
        $this->assertSame($full->rateLimitKey(self::NIK), $truncated->rateLimitKey(self::NIK));
    }

    public static function invalidPrefixBits(): array
    {
        return [[0], [2], [6], [-4], [260]];
    }

    #[DataProvider('invalidPrefixBits')]
    public function test_constructor_rejects_invalid_prefix_bits(int $bits): void
    {
        $this->expectException(InvalidArgumentException::class);

        new BlindIndex(self::KEY, $bits);
    }

    public function test_constructor_rejects_key_that_is_not_32_bytes(): void
    {
        $this->expectException(InvalidArgumentException::class);

        new BlindIndex(substr(self::KEY, 0, 31));
    }

    public function test_from_config_decodes_base64_key(): void
    {
        $index = BlindIndex::fromConfig('base64:'.base64_encode(self::KEY));

        $this->assertSame($this->index()->nik(self::NIK), $index->nik(self::NIK));
    }

    public static function emptyKeys(): array
    {
        return [[null], [''], ['   ']];
    }

    #[DataProvider('emptyKeys')]
    public function test_from_config_rejects_empty_key_with_clear_message(?string $key): void
    {
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('BLIND_INDEX_KEY belum diatur. Buat kunci dengan `php artisan blind-index:key`');

        BlindIndex::fromConfig($key);
    }

    public static function malformedKeys(): array
    {
        return [
            'tanpa awalan base64:' => [base64_encode(self::KEY)],
            'kunci mentah' => [self::KEY],
            'base64 tidak valid' => ['base64:bukan*base64!'],
            '16 byte' => ['base64:'.base64_encode(str_repeat('k', 16))],
            '64 byte' => ['base64:'.base64_encode(str_repeat('k', 64))],
        ];
    }

    #[DataProvider('malformedKeys')]
    public function test_from_config_rejects_malformed_key_without_echoing_it(string $key): void
    {
        try {
            BlindIndex::fromConfig($key);
            $this->fail('Kunci salah format seharusnya ditolak.');
        } catch (RuntimeException $exception) {
            $this->assertStringContainsString('BLIND_INDEX_KEY harus berformat base64:... dan berisi 32 byte', $exception->getMessage());
            $this->assertStringNotContainsString($key, $exception->getMessage());
        }
    }

    public static function configPrefixBits(): array
    {
        return [
            'null' => [null, 64],
            'string kosong' => ['', 64],
            'string angka' => ['16', 4],
            'int' => [24, 6],
        ];
    }

    #[DataProvider('configPrefixBits')]
    public function test_from_config_reads_prefix_bits(int|string|null $bits, int $expectedLength): void
    {
        $index = BlindIndex::fromConfig('base64:'.base64_encode(self::KEY), $bits);

        $this->assertSame($expectedLength, strlen($index->nikPrefix(self::NIK, 6)));
    }

    public static function invalidConfigPrefixBits(): array
    {
        return [
            'bukan angka' => ['abc'],
            'angka campur huruf' => ['16bit'],
            'bukan kelipatan 4' => ['10'],
            'terlalu besar' => ['512'],
            'nol' => [0],
            'boolean' => [true],
        ];
    }

    #[DataProvider('invalidConfigPrefixBits')]
    public function test_from_config_rejects_invalid_prefix_bits_with_clear_message(mixed $bits): void
    {
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('BLIND_INDEX_PREFIX_BITS harus kelipatan 4 antara 4 dan 256, atau dikosongkan.');

        BlindIndex::fromConfig('base64:'.base64_encode(self::KEY), $bits);
    }

    public function test_generated_key_is_random_and_accepted_by_from_config(): void
    {
        $key = BlindIndex::generateKey();

        $this->assertStringStartsWith('base64:', $key);
        $this->assertSame(32, strlen(base64_decode(substr($key, 7), true)));
        $this->assertNotSame($key, BlindIndex::generateKey());
        $this->assertInstanceOf(BlindIndex::class, BlindIndex::fromConfig($key));
    }
}
