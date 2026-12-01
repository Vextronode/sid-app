import type { UserRole } from '@/types'

/**
 * Keterangan untuk RW dan Kepala Dusun: permintaan akun warga (aktivasi,
 * ganti foto) selalu masuk ke RT wilayahnya lebih dulu, dan baru naik ke
 * jenjang berikutnya bila jabatan di bawahnya kosong (AreaApprovalRouter di
 * backend). Tanpa keterangan ini, tab yang hampir selalu kosong membingungkan.
 */
export function fallbackNote(role: UserRole | undefined): string | null {
  if (role === 'rw') {
    return 'Permintaan warga masuk ke Ketua RT wilayahnya lebih dulu. Permintaan baru masuk ke sini bila jabatan Ketua RT di wilayah Anda belum terisi.'
  }

  if (role === 'kadus') {
    return 'Permintaan warga masuk ke Ketua RT wilayahnya lebih dulu, lalu Ketua RW. Permintaan baru masuk ke sini bila jabatan Ketua RT dan Ketua RW di wilayah Anda belum terisi.'
  }

  return null
}
