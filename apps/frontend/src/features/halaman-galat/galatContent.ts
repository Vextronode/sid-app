import {
  Construction,
  LockKeyhole,
  RefreshCw,
  Signpost,
  TriangleAlert,
  WifiOff,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { STAF_APP_LABEL } from '@/lib/constants/app'

// Jenis halaman galat. Satu jenis bisa mewakili beberapa kode HTTP
// (unavailable: 429/502/503/504); offline dan update tidak punya kode.
export type GalatKind =
  'not-found' | 'forbidden' | 'server-error' | 'unavailable' | 'offline' | 'update'

export type GalatContent = {
  // Piktogram di dalam bingkai gapura.
  icon: LucideIcon
  title: string
  description: string
  // Ditampilkan kecil ("Kode galat 404") sebagai rujukan saat melapor ke
  // petugas. Pemanggil bisa menggantinya dengan status sebenarnya.
  code?: number
}

// Satu-satunya tempat teks halaman galat. Ditulis untuk warga awam: apa yang
// terjadi dan apa yang bisa dilakukan, tanpa istilah teknis dan tanpa
// permintaan maaf.
export const GALAT_CONTENT: Record<GalatKind, GalatContent> = {
  'not-found': {
    icon: Signpost,
    title: 'Halaman tidak ditemukan',
    description:
      'Alamat yang Anda buka tidak ada di situs ini. Mungkin ada salah ketik, atau halamannya sudah dipindahkan atau dihapus.',
    code: 404,
  },
  forbidden: {
    icon: LockKeyhole,
    title: 'Anda tidak punya akses ke halaman ini',
    description: `Halaman ini hanya untuk peran atau wilayah jabatan tertentu. Bila menurut Anda ini keliru, hubungi ${STAF_APP_LABEL} untuk memeriksa akun Anda.`,
    code: 403,
  },
  'server-error': {
    icon: TriangleAlert,
    title: 'Terjadi kesalahan',
    description:
      'Halaman ini gagal ditampilkan karena kendala pada sistem. Muat ulang halaman; bila masih terjadi, hubungi kantor desa.',
    code: 500,
  },
  unavailable: {
    icon: Construction,
    title: 'Layanan sedang tidak tersedia',
    description:
      'Server desa sedang dalam pemeliharaan atau mengalami gangguan. Halaman ini mencoba lagi secara otomatis, jadi Anda tidak perlu menutupnya.',
    code: 503,
  },
  offline: {
    icon: WifiOff,
    title: 'Tidak ada koneksi internet',
    description:
      'Periksa data seluler atau Wi-Fi Anda. Halaman ini dimuat ulang otomatis begitu koneksi kembali.',
  },
  update: {
    icon: RefreshCw,
    title: 'Aplikasi perlu dimuat ulang',
    description:
      'Sebagian halaman gagal dimuat, biasanya karena aplikasi baru saja diperbarui. Muat ulang untuk memakai versi terbaru.',
  },
}
