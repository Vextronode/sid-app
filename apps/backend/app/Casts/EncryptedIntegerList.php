<?php

namespace App\Casts;

/**
 * Daftar id bilangan bulat terenkripsi (mis. id Katalog Disabilitas &
 * Penyakit milik warga). Disimpan sebagai JSON terurut tanpa duplikat,
 * sehingga daftar yang sama selalu menghasilkan teks yang sama dan
 * EncryptedValue tidak menganggapnya berubah.
 */
class EncryptedIntegerList extends EncryptedValue
{
    /** @return list<int> */
    public static function normalize(mixed $value): array
    {
        $ids = array_map('intval', array_filter((array) $value, fn ($id) => is_numeric($id)));
        $ids = array_values(array_unique($ids));
        sort($ids);

        return $ids;
    }

    protected function encode(mixed $value): string
    {
        return (string) json_encode(self::normalize($value));
    }

    /** @return list<int> */
    protected function decode(string $value): array
    {
        return self::normalize(json_decode($value, true) ?? []);
    }
}
