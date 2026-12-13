// Galat memuat potongan kode (chunk) halaman yang dimuat lazy. Terjadi bila
// aplikasi baru saja dirilis ulang (berkas versi lama sudah dihapus dari
// server, sementara tab masih memakai versi lama) atau koneksi putus saat
// pindah halaman. Pesannya berbeda per browser: Chrome, Firefox, Safari, dan
// pemuat CSS Vite.
const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading chunk [\w-]+ failed/i

export function isChunkLoadError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false

  const { name, message } = error as { name?: unknown; message?: unknown }

  return (
    name === 'ChunkLoadError' || (typeof message === 'string' && CHUNK_ERROR_PATTERN.test(message))
  )
}

const RELOAD_KEY = 'sid-chunk-reload-at'
const RELOAD_COOLDOWN_MS = 30_000

// Muat ulang otomatis paling banyak sekali dalam 30 detik, agar halaman yang
// memang tidak bisa dimuat (mis. server sedang mati) tidak memuat ulang
// terus-menerus. Tanpa sessionStorage: tidak pernah otomatis.
export function canAutoReload(now = Date.now()): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY))

    return !(last > 0 && now - last < RELOAD_COOLDOWN_MS)
  } catch {
    return false
  }
}

export function markAutoReload(now = Date.now()) {
  try {
    window.sessionStorage.setItem(RELOAD_KEY, String(now))
  } catch {
    // Tanpa sessionStorage canAutoReload() sudah selalu false.
  }
}
