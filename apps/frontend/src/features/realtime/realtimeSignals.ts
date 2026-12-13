// ==========================================
// realtimeSignals.ts
// Sinyal realtime untuk halaman yang memuat datanya sendiri (useState, bukan
// React Query): antrean pengajuan data penduduk, aktivasi akun, ganti foto
// profil, dan menu Pengumuman. RealtimeBridge meneruskan event Reverb ke
// sini; halaman mendengarkan lewat useRealtimeSignal lalu mengambil ulang
// daftarnya.
// ==========================================

import { useEffect, useRef } from 'react'

export type RealtimeSignal =
  'citizen-data-submissions' | 'account-registrations' | 'profile-photo-requests' | 'announcements'

export const ALL_REALTIME_SIGNALS: readonly RealtimeSignal[] = [
  'citizen-data-submissions',
  'account-registrations',
  'profile-photo-requests',
  'announcements',
]

// Satu keputusan bisa menyimpan baris beberapa kali; sinyal yang berdekatan
// digabung menjadi satu pengambilan ulang (sama seperti surat).
export const SIGNAL_DEBOUNCE_MS = 300

const listeners = new Map<RealtimeSignal, Set<() => void>>()

export function emitRealtimeSignal(signal: RealtimeSignal) {
  listeners.get(signal)?.forEach((listener) => listener())
}

export function onRealtimeSignal(signal: RealtimeSignal, listener: () => void): () => void {
  const set = listeners.get(signal) ?? new Set<() => void>()
  set.add(listener)
  listeners.set(signal, set)

  return () => {
    set.delete(listener)
  }
}

/**
 * Panggil `callback` (digabung bila beruntun) setiap kali sinyal datang.
 * `enabled` false = tidak mendengarkan (mis. bukan warga).
 */
export function useRealtimeSignal(signal: RealtimeSignal, callback: () => void, enabled = true) {
  const latest = useRef(callback)

  useEffect(() => {
    latest.current = callback
  }, [callback])

  useEffect(() => {
    if (!enabled) return undefined

    let timer: ReturnType<typeof setTimeout> | null = null
    const unsubscribe = onRealtimeSignal(signal, () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        latest.current()
      }, SIGNAL_DEBOUNCE_MS)
    })

    return () => {
      unsubscribe()
      if (timer) clearTimeout(timer)
    }
  }, [signal, enabled])
}
