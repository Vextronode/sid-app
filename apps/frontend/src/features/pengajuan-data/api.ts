import api from '@/lib/api'
import type { IsoDateString } from '@/types'

// ======================================================
// Publik: pengajuan data penduduk oleh warga yang belum terdata
// ======================================================

export type SubmissionScope = 'person' | 'family'
export type SubmissionStatus = 'pending' | 'approved' | 'rejected'

export type Option = { value: string; label: string }

export type SubmissionOptions = {
  rts: { id: number; rt: string; rw: string | null; hamlet: string | null }[]
  occupations: { id: number; name: string }[]
  religions: Option[]
  last_educations: Option[]
  family_roles: Option[]
  marital_statuses: Option[]
  max_members: number
}

// Status untuk pengaju (tanpa NIK/No KK).
export type SubmissionStatusInfo = {
  // Kode pengajuan pendek (PD-XXXX-XXXX) untuk dicatat warga.
  code: string | null
  status: SubmissionStatus
  scope: SubmissionScope
  members: string[]
  notes: string | null
  submitted_at: IsoDateString | null
  decided_at: IsoDateString | null
  // Sesudah tanggal ini pengajuan dihapus dari sistem; null bila masih menunggu.
  purge_at: IsoDateString | null
}

export const getSubmissionOptions = () =>
  api.get<{ data: SubmissionOptions }>('/api/public/citizen-data-submissions/options')

export const submitCitizenData = (body: FormData) =>
  api.post<{ message: string; token: string; data: SubmissionStatusInfo }>(
    '/api/public/citizen-data-submissions',
    body,
  )

// Perangkat pengaju: token klaim tersimpan. Perangkat lain: kode + No KK.
export type StatusLookup = { token: string } | { code: string; no_kk: string }

export const getSubmissionStatus = (lookup: StatusLookup) =>
  api.post<{ data: SubmissionStatusInfo }>('/api/public/citizen-data-submissions/status', lookup)

// ======================================================
// Petugas (Staf SIDUTama, Kasi Pemerintahan): pemeriksaan
// ======================================================

// Di daftar NIK, No KK, dan nomor HP hanya tersamar (*_masked). Nilai utuh
// hanya ada di rincian (getCitizenDataSubmission), yang dicatat di Log Aktivitas.
export type SubmissionMember = {
  id: number
  nik_masked: string
  nik?: string
  name: string
  place_of_birth: string | null
  date_of_birth: string
  gender: 'L' | 'P'
  religion: string | null
  marital_status: string | null
  marital_status_label: string | null
  last_education: string | null
  family_role: string
  occupation: string | null
  father_name_text: string | null
  mother_name_text: string | null
  is_applicant: boolean
  has_ktp_photo: boolean
  // NIK sudah terdata (hanya saat menunggu).
  registered: boolean | null
  citizen_id: string | null
}

export type CitizenDataSubmission = {
  id: number
  code: string | null
  status: SubmissionStatus
  scope: SubmissionScope
  no_kk_masked: string
  no_kk?: string
  family_exists: boolean | null
  family_id: string | null
  family_address: string
  area: { rt_id: number; rt: string | null; rw: string | null; hamlet: string | null }
  residency_type: 'lokal' | 'pendatang'
  origin_region: string | null
  phone_masked: string
  phone?: string
  has_kk_photo: boolean
  has_face_photo: boolean
  members: SubmissionMember[]
  decided_by: string | null
  decided_at: IsoDateString | null
  decision_notes: string | null
  // Kapan pengajuan yang sudah diputuskan dihapus otomatis.
  purge_at: IsoDateString | null
  created_at: IsoDateString | null
}

export type SubmissionPage = {
  data: CitizenDataSubmission[]
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
    // Masa simpan pengajuan yang sudah diputuskan, dalam hari (0 = tidak dihapus).
    retention_days?: number
  }
}

const BASE = '/api/citizen-data-submissions'

export const listCitizenDataSubmissions = (params: {
  status?: SubmissionStatus
  code?: string
  page?: number
}) => api.get<SubmissionPage>(BASE, { params: { ...params, per_page: 10 } })

export const getCitizenDataSubmission = (id: number) =>
  api.get<{ data: CitizenDataSubmission }>(`${BASE}/${id}`)

export const approveCitizenDataSubmission = (id: number) =>
  api.post<{ message: string }>(`${BASE}/${id}/approve`)

export const rejectCitizenDataSubmission = (id: number, notes: string) =>
  api.post<{ message: string }>(`${BASE}/${id}/reject`, { notes })

// Foto dimuat lewat sesi (cookie), bukan URL publik.
export const submissionPhotoUrl = (id: number, kind: 'kk' | 'face') =>
  `${BASE}/${id}/photos/${kind}`

export const memberKtpUrl = (id: number, memberId: number) =>
  `${BASE}/${id}/members/${memberId}/ktp`

export const fetchSubmissionPhoto = (path: string) => api.get<Blob>(path, { responseType: 'blob' })
