// Pemeriksaan sesi (GET /api/user) yang gagal bukan karena belum login:
// server mati, sedang pemeliharaan, terlalu sibuk, atau koneksi putus.
export type SessionErrorKind = 'offline' | 'unavailable' | 'server-error'

export type SessionError = {
  kind: SessionErrorKind
  // Status HTTP; kosong bila tidak ada respons sama sekali.
  status?: number
  // Detik dari header Retry-After (mis. `php artisan down --retry=60`).
  retryAfter?: number
}

const UNAVAILABLE_STATUSES = new Set([429, 502, 503, 504])

type ErrorLike = {
  response?: { status?: number; headers?: Record<string, unknown> }
}

/**
 * null: galat lain (mis. 401/403) yang memang berarti belum login atau tidak
 * berhak, jadi alurnya tetap ke halaman masuk.
 */
export function classifySessionError(
  error: unknown,
  online: boolean = typeof navigator === 'undefined' ? true : navigator.onLine,
): SessionError | null {
  const response = (error as ErrorLike | null | undefined)?.response
  const status = response?.status

  if (status === undefined) {
    return { kind: online ? 'unavailable' : 'offline' }
  }

  if (UNAVAILABLE_STATUSES.has(status)) {
    return { kind: 'unavailable', status, retryAfter: parseRetryAfter(response?.headers) }
  }

  if (status >= 500) {
    return { kind: 'server-error', status }
  }

  return null
}

// Retry-After berisi jumlah detik atau tanggal HTTP.
function parseRetryAfter(headers: Record<string, unknown> | undefined): number | undefined {
  const raw = headers?.['retry-after']

  if (typeof raw !== 'string' && typeof raw !== 'number') return undefined

  const seconds = Number(raw)
  if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds)

  const date = typeof raw === 'string' ? Date.parse(raw) : Number.NaN
  if (Number.isFinite(date)) {
    const fromNow = Math.ceil((date - Date.now()) / 1000)

    return fromNow > 0 ? fromNow : undefined
  }

  return undefined
}

const DEFAULT_RETRY_SECONDS = 30
const MIN_RETRY_SECONDS = 5
const MAX_RETRY_SECONDS = 300

// Jeda coba lagi otomatis: Retry-After dari server bila ada, dibatasi 5 detik
// sampai 5 menit.
export function retryDelaySeconds(retryAfter: number | undefined): number {
  const seconds = retryAfter ?? DEFAULT_RETRY_SECONDS

  return Math.min(MAX_RETRY_SECONDS, Math.max(MIN_RETRY_SECONDS, seconds))
}
