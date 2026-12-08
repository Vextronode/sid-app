// Tanggal kalender (YYYY-MM-DD) menurut zona waktu perangkat.
//
// `Date#toISOString()` dan `new Date('YYYY-MM-DD')` memakai UTC, sehingga
// antara pukul 00.00–07.00 WIB "hari ini" versi UTC masih tanggal kemarin.
// Semua tanggal kalender di frontend lewat helper ini supaya seragam.

const pad = (number: number) => String(number).padStart(2, '0')

/** Tanggal kalender lokal dari sebuah Date, format YYYY-MM-DD. */
export function toLocalDateString(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Tanggal hari ini (zona waktu perangkat), format YYYY-MM-DD. */
export function todayDate() {
  return toLocalDateString(new Date())
}

/**
 * Baca string YYYY-MM-DD sebagai tengah malam waktu lokal (bukan UTC).
 * Mengembalikan null bila formatnya tidak dikenali.
 */
export function parseLocalDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return null

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}
