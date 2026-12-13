import { useLocation } from 'react-router-dom'

/**
 * Ada halaman sebelumnya di dalam aplikasi ini? BrowserRouter menyimpan urutan
 * entri riwayat di history.state.idx (0 = halaman pertama yang dibuka). Bila
 * halaman dibuka langsung dari tautan luar, tombol "Kembali" disembunyikan
 * agar tidak keluar dari situs.
 */
export function useCanGoBack() {
  // Dibaca ulang setiap pindah halaman.
  useLocation()

  const idx = (window.history.state as { idx?: unknown } | null)?.idx

  return typeof idx === 'number' && idx > 0
}
