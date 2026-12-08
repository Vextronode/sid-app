import { useEffect } from 'react'

// Jumlah popup yang sedang mengunci gulir halaman (popup bisa bertumpuk).
let locks = 0
let saved: { overflow: string; bodyOverflow: string; gutter: string } | null = null

/**
 * Mengunci gulir halaman di belakang popup selama `active`.
 *
 * Tanpa kunci, gulir di dalam popup yang sudah mentok "tembus" ke halaman.
 * Di ponsel, gulir halaman itu memunculkan atau menyembunyikan bilah alamat
 * browser, tinggi layar berubah, dan footer popup (mis. tombol Setuju/Tolak)
 * sempat terdorong keluar layar. Ruang scrollbar desktop tetap dipertahankan
 * (scrollbar-gutter) supaya halaman di belakang tidak bergeser.
 */
export function useBodyScrollLock(active = true) {
  useEffect(() => {
    if (!active) return undefined

    const html = document.documentElement
    const { body } = document

    if (locks === 0) {
      saved = {
        overflow: html.style.overflow,
        bodyOverflow: body.style.overflow,
        gutter: html.style.scrollbarGutter,
      }
      // Halaman yang punya scrollbar: sisakan ruangnya saat disembunyikan.
      if (window.innerWidth - html.clientWidth > 0) html.style.scrollbarGutter = 'stable'
      html.style.overflow = 'hidden'
      body.style.overflow = 'hidden'
    }
    locks += 1

    return () => {
      locks -= 1
      if (locks === 0 && saved) {
        html.style.overflow = saved.overflow
        body.style.overflow = saved.bodyOverflow
        html.style.scrollbarGutter = saved.gutter
        saved = null
      }
    }
  }, [active])
}
