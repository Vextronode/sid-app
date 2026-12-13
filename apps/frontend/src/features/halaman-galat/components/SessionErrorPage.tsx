import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { RefreshCw } from 'lucide-react'

import { retryDelaySeconds } from '../utils/sessionError'
import type { SessionError } from '../utils/sessionError'
import { ErrorState, GalatAction } from './ErrorState'
import { StandaloneErrorPage } from './StandaloneErrorPage'

type SessionErrorPageProps = {
  error: SessionError
  // Memeriksa sesi lagi tanpa loader layar penuh. Berhasil: ProtectedRoute
  // langsung menampilkan halaman tujuan; gagal: error baru menggantikan ini.
  onRetry: () => Promise<unknown>
}

// Teks 500 di sini menggantikan saran "muat ulang", karena halaman ini
// sudah mencoba lagi sendiri.
const SERVER_ERROR_DESCRIPTION =
  'Server desa mengalami kendala saat memeriksa akun Anda. Halaman ini mencoba lagi secara otomatis; bila masih terjadi, hubungi kantor desa.'

/**
 * Pengganti halaman yang butuh login saat sesi tidak bisa diperiksa karena
 * server mati, sedang pemeliharaan, atau koneksi putus. Sebelumnya kondisi
 * ini dianggap belum login sehingga pengguna dilempar ke halaman masuk.
 * Mencoba lagi otomatis: hitung mundur untuk server, peristiwa `online`
 * untuk koneksi.
 */
export function SessionErrorPage({ error, onRetry }: SessionErrorPageProps) {
  const [retrying, setRetrying] = useState(false)
  const offline = error.kind === 'offline'

  const retry = useCallback(async () => {
    setRetrying(true)

    try {
      await onRetry()
    } finally {
      setRetrying(false)
    }
  }, [onRetry])

  const retryWhenOnline = useEffectEvent(() => {
    if (!retrying) void retry()
  })

  useEffect(() => {
    if (!offline) return undefined

    const handleOnline = () => retryWhenOnline()
    window.addEventListener('online', handleOnline)
    return () => window.removeEventListener('online', handleOnline)
  }, [offline])

  let status

  if (retrying) {
    status = (
      <p className="sid-galat-status" role="status">
        Menghubungkan ke server…
      </p>
    )
  } else if (offline) {
    status = <p className="sid-galat-status">Menunggu koneksi kembali…</p>
  } else {
    // Dipasang ulang (dari awal) setiap kali percobaan berikutnya gagal.
    status = <RetryCountdown seconds={retryDelaySeconds(error.retryAfter)} onElapsed={retry} />
  }

  return (
    <StandaloneErrorPage>
      <ErrorState
        kind={error.kind}
        code={error.status ?? null}
        description={error.kind === 'server-error' ? SERVER_ERROR_DESCRIPTION : undefined}
        actions={
          <GalatAction icon={RefreshCw} onClick={() => void retry()} disabled={retrying}>
            {offline ? 'Coba lagi' : 'Coba lagi sekarang'}
          </GalatAction>
        }
        status={status}
      />
    </StandaloneErrorPage>
  )
}

function RetryCountdown({ seconds, onElapsed }: { seconds: number; onElapsed: () => void }) {
  const [remaining, setRemaining] = useState(seconds)
  const elapse = useEffectEvent(onElapsed)

  useEffect(() => {
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      const left = Math.max(0, seconds - Math.round((Date.now() - startedAt) / 1000))

      setRemaining(left)

      if (left === 0) {
        window.clearInterval(timer)
        elapse()
      }
    }, 1000)

    return () => window.clearInterval(timer)
  }, [seconds])

  // Hitungan tidak diumumkan pembaca layar tiap detik (bukan live-region);
  // penjelasan di atasnya sudah menyebut halaman ini mencoba lagi sendiri.
  return (
    <p className="sid-galat-status">
      <span className="sid-galat-status-track" aria-hidden="true">
        <span
          className="sid-galat-status-fill"
          style={{ transform: `scaleX(${remaining / seconds})` }}
        />
      </span>
      Mencoba lagi dalam {remaining} detik
    </p>
  )
}
