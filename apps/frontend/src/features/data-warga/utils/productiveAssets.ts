// Aset produktif KK (survei sosio-ekonomi) disimpan API sebagai objek
// {jenis: keterangan}. Di form, objek itu diisi per baris supaya admin tidak
// perlu menulis JSON.
export type AssetRow = { jenis: string; keterangan: string }

// Saran jenis di isian; jenis lain tetap bisa diketik bebas.
export const ASSET_SUGGESTIONS = [
  'Kendaraan',
  'Lahan pertanian',
  'Ternak',
  'Alat pertanian',
  'Alat usaha',
  'Bangunan usaha',
]

// Nilai data lama bisa berupa angka, daftar, atau objek: dibaca sebagai teks biasa.
function assetText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak'
  if (Array.isArray(value)) return value.map(assetText).filter(Boolean).join(', ')
  if (typeof value === 'object') {
    return Object.entries(value)
      .map(([key, item]) => [key, assetText(item)].filter(Boolean).join(': '))
      .join(', ')
  }

  return String(value)
}

// Data lama berbentuk daftar dibaca sebagai jenis tanpa keterangan.
export function assetRowsFrom(value: unknown): AssetRow[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => ({ jenis: assetText(item), keterangan: '' }))
      .filter((row) => row.jenis)
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).map(([jenis, keterangan]) => ({
      jenis,
      keterangan: assetText(keterangan),
    }))
  }

  return []
}

export type AssetsPayload =
  { value: Record<string, string | null> | null; error?: undefined } | { error: string }

// Baris kembali ke objek untuk API: keterangan kosong jadi null, baris yang
// kosong seluruhnya diabaikan, dan tanpa baris sama sekali hasilnya null.
// Jenis kosong (padahal keterangannya diisi) atau jenis ganda ditolak dengan
// pesan galat karena keduanya tidak bisa dijadikan kunci objek.
export function assetsPayload(rows: AssetRow[]): AssetsPayload {
  const value: Record<string, string | null> = {}
  const seen = new Set<string>()

  for (const row of rows) {
    const jenis = row.jenis.trim()
    const keterangan = row.keterangan.trim()
    if (!jenis) {
      if (!keterangan) continue

      return { error: 'Isi jenis aset untuk setiap aset yang diberi keterangan.' }
    }
    const key = jenis.toLocaleLowerCase('id')
    if (seen.has(key)) return { error: `Jenis aset "${jenis}" tercantum lebih dari sekali.` }
    seen.add(key)
    value[jenis] = keterangan || null
  }

  return { value: Object.keys(value).length ? value : null }
}
