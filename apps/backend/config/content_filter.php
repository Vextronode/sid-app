<?php

/*
 * Penyaring isian teks (RejectInappropriateContent). Kata dicocokkan per
 * kata utuh, tidak sebagai potongan kata lain (mis. "perek" tidak menolak
 * "perekonomian"), setelah huruf kecil, angka/simbol pengganti huruf
 * (b4ngs@t), dan huruf berulang (bangsaaat) dinormalkan. Kata dengan
 * akhiran umum (kontolnya, bangsatlah) ikut ditolak.
 *
 * Nama hewan seperti anjing, monyet, dan babi sengaja tidak dimasukkan:
 * kata itu wajar dipakai (mis. usaha ternak). Kata "kelamin" juga tidak,
 * karena dipakai di isian "jenis kelamin".
 */

return [

    'blocked_words' => [
        // Alat kelamin dan seksual
        'kontol', 'memek', 'ngentot', 'entot', 'ngewe', 'jembut', 'pepek',
        'peler', 'titit', 'tetek', 'toket', 'itil', 'puki', 'pukimak', 'kimak',
        'coli', 'colmek', 'sange', 'bokep', 'lonte', 'pelacur', 'sundal',
        'perek', 'jablay', 'bispak', 'bencong',

        // Makian dan hinaan
        'bangsat', 'bajingan', 'brengsek', 'keparat', 'kampret', 'bedebah',
        'tai', 'taik', 'goblok', 'goblog', 'tolol', 'bego', 'idiot', 'dungu',
        'sialan', 'jancok', 'jancuk', 'dancok', 'bacot', 'bacod', 'ngehe',
        'laknat',

        // Bahasa Inggris
        'fuck', 'fucking', 'fucker', 'motherfucker', 'shit', 'bitch',
        'asshole', 'bastard', 'pussy', 'cunt', 'whore', 'slut', 'nigga',
        'nigger',
    ],

    // Akhiran yang boleh menempel pada kata terlarang.
    'suffixes' => ['nya', 'mu', 'ku', 'lah', 'in', 'an', 'kau'],

    // Isian yang tidak diperiksa: rahasia acak atau kata sandi, bukan teks
    // yang ditampilkan ke orang lain.
    'skip_fields' => [
        'password', 'password_confirmation', 'current_password', 'token',
    ],

    // Endpoint yang isiannya bukan teks untuk ditampilkan: data teknis
    // (API integrasi, otorisasi channel realtime, langganan Web Push) atau
    // hanya kunci pencarian akun (username/email saat login dan atur ulang
    // kata sandi). Username dibuat dari nama warga, jadi tidak boleh
    // ditolak saat login.
    'skip_paths' => [
        'api/integrations/*',
        'api/broadcasting/auth',
        'api/push-subscriptions',
        'login',
        'forgot-password',
        'reset-password',
    ],

];
