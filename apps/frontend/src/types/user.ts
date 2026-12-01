// Akun pengguna. Sumber: UserResource, enum UserRole (backend).
import type { IsoDateString, Uuid } from './api'
import type { Citizen, Official } from './citizen'

export type UserRole =
  | 'warga'
  | 'rt'
  | 'rw'
  | 'kadus'
  | 'kasi_pemerintahan'
  | 'kaur_tu_umum'
  | 'staf_sid'
  | 'kepala_desa'
  | 'sekretaris_desa'

// Status pendaftaran akun warga yang belum diverifikasi petugas wilayah.
export type AccountVerification = {
  status: 'pending' | 'rejected'
  notes: string | null
  submitted_at: IsoDateString | null
  decided_at: IsoDateString | null
  rejection_count: number
  max_rejections: number
}

export type User = {
  id: Uuid
  village_id: Uuid
  citizen_id: Uuid | null
  name: string
  username: string | null
  role: UserRole
  role_label: string | null
  photo_url: string | null
  email: string | null
  // NIK utuh hanya dikirim untuk akun milik sendiri (GET /api/user).
  nik?: string | null
  // Menu Data Usaha Warga (Staf SIDUTama dan petugas SKU); hanya GET /api/user.
  can_view_citizen_businesses?: boolean
  // Menu Data CPMI (Staf SIDUTama, Kades/Sekdes, petugas F11); hanya GET /api/user.
  can_view_migrant_workers?: boolean
  is_active: boolean
  must_change_password: boolean
  // Pendaftar online yang belum diverifikasi (akses terbatas: hanya
  // notifikasi); null bila akun bisa dipakai penuh. Hanya GET /api/user.
  account_verification?: AccountVerification | null
  created_at: IsoDateString | null
  updated_at: IsoDateString | null
  citizen?: Citizen
  official?: Official
}
