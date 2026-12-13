import type { ApiErrorBody } from '@/types'

import { notifyError } from './toast'

// Error yang pesannya boleh ditampilkan apa adanya ke pengguna.
export type UserFacingError = Error & { userFacing: true }

// Kiriman melebihi batas unggah Nginx (client_max_body_size): ditolak sebelum
// sampai ke Laravel, jadi respons 413-nya berupa halaman HTML tanpa pesan.
export const PAYLOAD_TOO_LARGE_MESSAGE =
  'Ukuran berkas terlalu besar untuk dikirim. Kecilkan atau kurangi berkasnya lalu coba lagi.'

// Permintaan gagal karena perangkat sedang tidak terhubung ke internet.
export const OFFLINE_MESSAGE = 'Tidak ada koneksi internet. Periksa jaringan Anda lalu coba lagi.'

// Pesan untuk galat tanpa pesan backend yang penyebabnya jelas dari
// transportnya. Galat jaringan lain (server tidak terjangkau) tetap memakai
// pesan cadangan pemanggil.
function transportErrorMessage(error: unknown): string | null {
  const err = error as { isAxiosError?: boolean; response?: { status?: number } } | null | undefined

  if (err?.response?.status === 413) return PAYLOAD_TOO_LARGE_MESSAGE

  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  if (err?.isAxiosError === true && !err.response && offline) return OFFLINE_MESSAGE

  return null
}

// Pesan error untuk pengguna. Hanya memakai pesan dari backend (berbahasa
// Indonesia), error yang sengaja dibuat untuk pengguna (`userFacing`), atau
// pesan transport di atas, tidak pernah pesan teknis axios/browser seperti
// "Network Error" atau "Request failed with status code 500".
export function getApiErrorMessage(error: unknown, fallback: string): string {
  const err = error as
    | { response?: { data?: ApiErrorBody }; userFacing?: boolean; message?: string }
    | null
    | undefined
  const errors = err?.response?.data?.errors

  if (errors && typeof errors === 'object') {
    const first = Object.values(errors).flat()[0]

    if (first) return first
  }

  const message = err?.response?.data?.message

  if (typeof message === 'string' && message) return message
  if (err?.userFacing && err.message) return err.message

  return transportErrorMessage(error) ?? fallback
}

// Galat yang sudah diberi umpan balik oleh interceptor api (lib/api.ts):
// kata tidak pantas (toast peringatan) dan wajib ganti kata sandi (pindah
// halaman). Tidak ditampilkan dua kali.
const HANDLED_BY_INTERCEPTOR = new Set(['inappropriate_content', 'password_change_required'])

/**
 * Seperti getApiErrorMessage, sekaligus menampilkan toast error. Dipakai
 * untuk aksi yang gagal (simpan, hapus, setujui, unggah): pesan inline di
 * form atau panel tetap ditampilkan pemanggil, toast memastikan kegagalan
 * terlihat walau pesan inline sedang di luar layar (mis. modal panjang).
 */
export function notifyApiError(error: unknown, fallback: string): string {
  const message = getApiErrorMessage(error, fallback)

  if (!HANDLED_BY_INTERCEPTOR.has(apiErrorBody(error)?.code ?? '')) notifyError(message)

  return message
}

// Galat dibaca secara struktural: galat axios maupun objek tiruan di test.
type ErrorLike = { response?: { status?: number; data?: ApiErrorBody } }

function asErrorLike(error: unknown): ErrorLike | undefined {
  return typeof error === 'object' && error !== null ? (error as ErrorLike) : undefined
}

// Status HTTP galat API; undefined bila tidak ada respons (mis. jaringan putus).
export function apiErrorStatus(error: unknown): number | undefined {
  return asErrorLike(error)?.response?.status
}

// Isi respons galat API ({ message, errors }); undefined bila tidak ada respons.
export function apiErrorBody(error: unknown): ApiErrorBody | undefined {
  return asErrorLike(error)?.response?.data
}

// Error yang pesannya aman ditampilkan apa adanya.
export function userFacingError(message: string): UserFacingError {
  const error = new Error(message) as UserFacingError
  error.userFacing = true

  return error
}

// Untuk respons fetch yang gagal: ambil `message` JSON dari backend bila
// ada, selain itu pakai pesan cadangan berbahasa Indonesia.
export async function responseError(response: Response, fallback: string) {
  let message = response.status === 413 ? PAYLOAD_TOO_LARGE_MESSAGE : fallback

  try {
    const data = JSON.parse(await response.text())

    if (typeof data?.message === 'string' && data.message) message = data.message
  } catch {
    // Body bukan JSON (mis. halaman HTML error): pakai pesan cadangan.
  }

  return userFacingError(message)
}
