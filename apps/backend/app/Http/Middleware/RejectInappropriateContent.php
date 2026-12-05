<?php

namespace App\Http\Middleware;

use App\Support\ContentFilter;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Symfony\Component\HttpFoundation\Response;

/**
 * Menolak isian teks yang mengandung kata kasar atau emoji, di semua form
 * sekaligus (nama, alamat, isian surat, berita, dst). Responsnya 422 dengan
 * format error validasi biasa ditambah `code: inappropriate_content`, yang
 * dipakai frontend untuk menampilkan toast peringatan.
 *
 * Endpoint di `content_filter.skip_paths` tidak diperiksa: API integrasi,
 * data teknis (channel realtime, Web Push), dan kunci pencarian akun saat
 * login/atur ulang kata sandi.
 */
class RejectInappropriateContent
{
    public function __construct(private ContentFilter $filter) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! in_array($request->method(), ['POST', 'PUT', 'PATCH'], true) || $request->is(...config('content_filter.skip_paths', []))) {
            return $next($request);
        }

        $skip = config('content_filter.skip_fields', []);
        $errors = [];

        foreach (Arr::dot($request->input()) as $field => $value) {
            if (! is_string($value) || in_array(Arr::last(explode('.', (string) $field)), $skip, true)) {
                continue;
            }

            $violation = $this->filter->violation($value);

            if ($violation !== null) {
                $errors[$field] = [$violation];
            }
        }

        if ($errors === []) {
            return $next($request);
        }

        return response()->json([
            'message' => Arr::first($errors)[0],
            'code' => 'inappropriate_content',
            'errors' => $errors,
        ], 422);
    }
}
