// Aturan pencarian NIK di Data Penduduk, sama dengan backend
// (IndexCitizenRequest). NIK tersimpan terenkripsi dan dicari lewat blind
// index, jadi yang bisa dicari hanya NIK lengkap, 6 digit kode wilayah
// (kecamatan), atau minimal 12 digit awal. Teks selain angka dicari di nama.

export const CITIZEN_SEARCH_PLACEHOLDER = 'Cari nama atau NIK warga...'

export const NIK_SEARCH_HINT = 'NIK: lengkap, 6 digit kode wilayah, atau minimal 12 digit awal.'

export const NIK_SEARCH_MESSAGES = {
  tooShort: 'Masukkan minimal 6 digit NIK.',
  prefixLength: 'Masukkan 6 digit kode wilayah atau minimal 12 digit NIK.',
  tooLong: 'NIK terdiri dari 16 digit.',
} as const

/** Pesan bila pencarian berupa angka yang tidak bisa dilayani; null bila boleh dikirim. */
export function nikSearchError(term: string): string | null {
  const value = term.trim()

  if (!/^[0-9]+$/.test(value)) return null
  if (value.length < 6) return NIK_SEARCH_MESSAGES.tooShort
  if (value.length > 6 && value.length < 12) return NIK_SEARCH_MESSAGES.prefixLength
  if (value.length > 16) return NIK_SEARCH_MESSAGES.tooLong

  return null
}
