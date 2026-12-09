import type { User, UserRole } from '@/types'

// Menu sidebar semua pejabat (OperatorDesaLayout): route -> peran yang boleh
// membukanya. Juga dipakai ProtectedRoute di App.tsx agar menu dan akses
// route tidak berbeda.
export const OPERATOR_ROUTE_CAPABILITIES: Record<string, UserRole[]> = {
  // Beranda, surat yang diproses, Manajemen Akun, dan Data Penduduk pejabat
  // wilayah; Kades & Sekdes berbagi halaman /admin/kades.
  '/admin/rt': ['rt'],
  '/admin/rt/surat': ['rt'],
  '/admin/rw': ['rw'],
  '/admin/rw/surat': ['rw'],
  '/admin/kadus': ['kadus'],
  '/admin/kadus/surat': ['kadus'],
  '/admin/kades': ['kepala_desa', 'sekretaris_desa'],
  '/admin/kades/surat': ['kepala_desa', 'sekretaris_desa'],
  '/admin/operator-desa': ['kasi_pemerintahan', 'kaur_tu_umum', 'staf_sid'],
  '/admin/operator-desa/surat': ['kasi_pemerintahan', 'kaur_tu_umum', 'staf_sid'],
  // Pengajuan surat pribadi; Staf SIDUTama juga warga desa.
  '/admin/surat-saya': [
    'rt',
    'rw',
    'kadus',
    'kepala_desa',
    'sekretaris_desa',
    'kasi_pemerintahan',
    'kaur_tu_umum',
    'staf_sid',
  ],
  // Data Penduduk khusus-baca, isinya dibatasi wilayah peran (backend).
  '/admin/rt/data-penduduk': ['rt'],
  '/admin/rw/data-penduduk': ['rw'],
  '/admin/kadus/data-penduduk': ['kadus'],
  '/admin/kades/data-penduduk': ['kepala_desa', 'sekretaris_desa'],
  // Staf SIDUTama dan Kasi Pemerintahan mengelola; Kaur TU & Umum hanya melihat.
  '/admin/data-warga': ['kasi_pemerintahan', 'kaur_tu_umum', 'staf_sid'],
  // Pengajuan data penduduk dari warga yang belum terdata: yang berhak
  // menambah warga (Staf SIDUTama, Kasi Pemerintahan).
  '/admin/pengajuan-data': ['kasi_pemerintahan', 'staf_sid'],
  // Data Usaha Warga (baca saja): Staf SIDUTama, Kades/Sekdes, petugas SKU,
  // dan RT/RW/Kadus (hanya warga di wilayahnya, disaring backend). Petugas
  // SKU mengikuti jenis surat dan pejabat wilayah butuh wilayah jabatan, jadi
  // menu juga butuh flag dari GET /api/user (lihat FLAG_GATED_ROUTES).
  '/admin/data-usaha': [
    'rt',
    'rw',
    'kadus',
    'kepala_desa',
    'sekretaris_desa',
    'kasi_pemerintahan',
    'kaur_tu_umum',
    'staf_sid',
  ],
  // Data CPMI (baca saja): Staf SIDUTama, Kades/Sekdes, petugas F11
  // (mengikuti jenis layanan), dan RT/RW/Kadus (hanya warga di wilayahnya);
  // juga butuh flag dari GET /api/user.
  '/admin/data-cpmi': [
    'rt',
    'rw',
    'kadus',
    'kepala_desa',
    'sekretaris_desa',
    'kasi_pemerintahan',
    'kaur_tu_umum',
    'staf_sid',
  ],
  // Master Data Penduduk: dikelola Staf SIDUTama dan Kasi Pemerintahan.
  '/admin/kelola-wilayah': ['kasi_pemerintahan', 'staf_sid'],
  '/admin/kelola-pekerjaan': ['kasi_pemerintahan', 'staf_sid'],
  '/admin/kelola-disabilitas-penyakit': ['kasi_pemerintahan', 'staf_sid'],
  // Aktivasi akun dan request ganti foto profil warga (petugas wilayah).
  '/admin/rt/manajemen-akun': ['rt'],
  '/admin/rw/manajemen-akun': ['rw'],
  '/admin/kadus/manajemen-akun': ['kadus'],
  '/admin/manajemen-user': ['staf_sid'],
  '/admin/pengajuan-reset': ['staf_sid'],
  '/admin/pejabat-desa': ['staf_sid'],
  '/admin/kelola-profil-desa': ['staf_sid'],
  '/admin/kelola-berita': ['staf_sid'],
  '/admin/kelola-peraturan': ['staf_sid'],
  '/admin/pengumuman': ['staf_sid'],
  '/admin/halaman-informasi': ['staf_sid'],
  '/admin/pengaturan-persetujuan': ['staf_sid'],
  '/admin/alur-persetujuan': ['staf_sid'],
  '/admin/log-aktivitas': ['staf_sid'],
  // Akun yang mengaktifkan notifikasi browser (Web Push) dan status perangkatnya.
  '/admin/pelanggan-notifikasi': ['staf_sid'],
  // Token aplikasi pihak ketiga (Cimart, dll.).
  '/admin/integrasi': ['staf_sid'],
  '/admin/organisasi/bpd': ['staf_sid'],
  '/admin/organisasi/lembaga': ['staf_sid'],
}

export const OPERATOR_ROLES: UserRole[] = [
  ...new Set(Object.values(OPERATOR_ROUTE_CAPABILITIES).flat()),
]

export const ROLE_NAVIGATION = Object.fromEntries(
  OPERATOR_ROLES.map((role) => [
    role,
    Object.entries(OPERATOR_ROUTE_CAPABILITIES)
      .filter(([, allowedRoles]) => allowedRoles.includes(role))
      .map(([route]) => route),
  ]),
)

export function getOperatorAllowedRoles(route: string) {
  const allowedRoles = OPERATOR_ROUTE_CAPABILITIES[route]

  if (!allowedRoles) {
    throw new Error(`Route operator "${route}" belum memiliki capability role.`)
  }

  return allowedRoles
}

// Route yang selain peran juga butuh hak akses dinamis dari GET /api/user.
const FLAG_GATED_ROUTES: Record<string, (user: User) => boolean> = {
  '/admin/data-usaha': (user) => user.can_view_citizen_businesses === true,
  '/admin/data-cpmi': (user) => user.can_view_migrant_workers === true,
}

// Menu dan route yang boleh dibuka akun ini: peran cocok dan, bila route
// memerlukannya, flag akses dari backend bernilai true.
export function canOpenOperatorRoute(user: User | null | undefined, route: string) {
  if (!user || !(ROLE_NAVIGATION[user.role] ?? []).includes(route)) return false

  return FLAG_GATED_ROUTES[route]?.(user) ?? true
}
