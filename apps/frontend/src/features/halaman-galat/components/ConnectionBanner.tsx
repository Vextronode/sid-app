import '@/styles/halaman-galat.css'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Wifi, WifiOff } from 'lucide-react'

import { useOnlineStatus } from '../hooks/useOnlineStatus'

// Lama pesan "tersambung kembali" tampil.
export const RESTORED_VISIBLE_MS = 4000
const OFFSET_VAR = '--sid-connection-offset'
// Jarak antara banner dan toast di atasnya.
const OFFSET_GAP_PX = 8

/**
 * Banner global di bawah layar selama browser offline, lalu pesan singkat
 * saat koneksi kembali. Tidak menghalangi halaman: data yang sudah dimuat
 * tetap bisa dibaca, dan React Query memuat ulang data begitu online.
 * Wilayah live-region selalu dirender agar perubahan diumumkan pembaca layar.
 */
export function ConnectionBanner() {
  const online = useOnlineStatus()
  const [restored, setRestored] = useState(false)
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let timer: number | undefined

    const handleOnline = () => {
      window.clearTimeout(timer)
      setRestored(true)
      timer = window.setTimeout(() => setRestored(false), RESTORED_VISIBLE_MS)
    }
    const handleOffline = () => {
      window.clearTimeout(timer)
      setRestored(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const visible = !online || restored

  // Tinggi banner disimpan di --sid-connection-offset agar toast naik di
  // atasnya (sid-global.css), sama seperti --bd-sticky-offset di header publik.
  useEffect(() => {
    const element = barRef.current
    const root = document.documentElement

    if (!visible || !element || typeof ResizeObserver === 'undefined') return undefined

    const observer = new ResizeObserver(([entry]) => {
      const height = Math.ceil((entry.target as HTMLElement).offsetHeight)

      // 0: banner disembunyikan CSS karena halaman offline penuh sedang tampil.
      if (height === 0) root.style.removeProperty(OFFSET_VAR)
      else root.style.setProperty(OFFSET_VAR, `${height + OFFSET_GAP_PX}px`)
    })
    observer.observe(element)

    return () => {
      observer.disconnect()
      root.style.removeProperty(OFFSET_VAR)
    }
  }, [visible])

  return createPortal(
    <div className="sid-galat-connection" role="status" aria-live="polite">
      {visible && (
        <div
          ref={barRef}
          className={`sid-galat-connection-bar${online ? ' sid-galat-connection-bar--online' : ''}`}
        >
          {online ? (
            <Wifi size={20} className="sid-galat-connection-icon" aria-hidden="true" />
          ) : (
            <WifiOff size={20} className="sid-galat-connection-icon" aria-hidden="true" />
          )}
          <p>
            {online ? (
              'Koneksi internet tersambung kembali.'
            ) : (
              <>
                <strong>Tidak ada koneksi internet.</strong> Data di layar mungkin belum terbaru.
              </>
            )}
          </p>
        </div>
      )}
    </div>,
    document.body,
  )
}
