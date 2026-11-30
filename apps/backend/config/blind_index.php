<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Kunci blind index NIK dan No KK
    |--------------------------------------------------------------------------
    | NIK dan No KK disimpan terenkripsi; pencariannya lewat blind index
    | (HMAC-SHA256) dengan kunci ini. Terpisah dari APP_KEY, berformat
    | base64:... (32 byte), dibuat dengan `php artisan blind-index:key`.
    |
    | Jangan simpan kunci ini bersama backup database: siapa pun yang
    | memegang keduanya bisa menebak NIK dari index-nya.
    */

    'key' => env('BLIND_INDEX_KEY'),

    /*
    |--------------------------------------------------------------------------
    | Pemotongan index prefix NIK
    |--------------------------------------------------------------------------
    | Panjang index prefix NIK dalam bit (kelipatan 4, 4 sampai 256).
    | Kosong berarti tidak dipotong (256 bit). Index yang dipotong
    | membocorkan lebih sedikit, tetapi hasil pencariannya menjadi kandidat
    | yang dicocokkan ulang setelah dekripsi. Index NIK dan No KK lengkap
    | tidak pernah dipotong.
    */

    'prefix_bits' => env('BLIND_INDEX_PREFIX_BITS'),

];
