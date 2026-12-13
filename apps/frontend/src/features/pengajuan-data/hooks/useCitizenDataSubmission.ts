// ==========================================
// useCitizenDataSubmission.ts
// Pengajuan data penduduk dari halaman publik: form (per orang atau satu
// KK), kirim, lalu pantau status dengan token klaim. Token disimpan di
// localStorage supaya pengaju bisa menutup tab dan kembali lagi (pola sama
// dengan lupa kata sandi via NIK).
// ==========================================

import { useCallback, useEffect, useState } from 'react'

import { apiErrorBody, getApiErrorMessage, notifyApiError } from '@/shared/lib/apiError'
import { notifySuccess } from '@/shared/lib/toast'
import {
  getSubmissionOptions,
  getSubmissionStatus,
  submitCitizenData,
} from '@/features/pengajuan-data/api'
import type {
  SubmissionOptions,
  SubmissionScope,
  SubmissionStatusInfo,
} from '@/features/pengajuan-data/api'
import { shrinkImage } from '@/features/pengajuan-data/utils/shrinkImage'
import { parseLocalDate } from '@/shared/lib/localDate'

const STORAGE_KEY = 'sid_citizen_data_submission_token'

export type MemberForm = {
  key: string
  nik: string
  name: string
  place_of_birth: string
  date_of_birth: string
  gender: string
  religion: string
  marital_status: string
  last_education: string
  family_role: string
  occupation_id: string
  father_name_text: string
  mother_name_text: string
  ktp_photo: File | null
}

export type FamilyForm = {
  scope: SubmissionScope
  no_kk: string
  family_address: string
  rt_id: string
  residency_type: 'lokal' | 'pendatang'
  origin_region: string
  phone: string
}

let memberSeq = 0

export function emptyMember(): MemberForm {
  memberSeq += 1

  return {
    key: `anggota-${memberSeq}`,
    nik: '',
    name: '',
    place_of_birth: '',
    date_of_birth: '',
    gender: '',
    religion: '',
    marital_status: '',
    last_education: '',
    family_role: '',
    occupation_id: '',
    father_name_text: '',
    mother_name_text: '',
    ktp_photo: null,
  }
}

const INITIAL_FAMILY: FamilyForm = {
  scope: 'person',
  no_kk: '',
  family_address: '',
  rt_id: '',
  residency_type: 'lokal',
  origin_region: '',
  phone: '',
}

function readToken() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

function writeToken(token: string | null) {
  try {
    if (token) localStorage.setItem(STORAGE_KEY, token)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Mode privat: token hanya tampil di layar.
  }
}

// Wajib ber-KTP: 17 tahun ke atas atau pernah kawin (sama dengan backend).
export function requiresKtp(member: MemberForm) {
  if (member.marital_status && member.marital_status !== 'belum_kawin') return true
  if (!member.date_of_birth) return false

  // Dibaca sebagai tanggal lokal: `new Date('YYYY-MM-DD')` berarti tengah
  // malam UTC dan bisa bergeser sehari di zona waktu lain.
  const birth = parseLocalDate(member.date_of_birth)
  if (!birth) return false
  const now = new Date()
  let age = now.getFullYear() - birth.getFullYear()
  const beforeBirthday =
    now.getMonth() < birth.getMonth() ||
    (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())
  if (beforeBirthday) age -= 1

  return age >= 17
}

// Hubungan dalam keluarga yang masuk akal untuk jenis kelamin dan status
// perkawinan anggota (sama dengan backend StoreCitizenDataSubmissionRequest):
// suami/istri sesuai jenis kelamin dan pernah kawin; menantu, orang tua, dan
// mertua pernah kawin.
const MALE_ONLY_ROLES = ['suami']
const FEMALE_ONLY_ROLES = ['istri']
const EVER_MARRIED_ROLES = ['suami', 'istri', 'menantu', 'orang_tua', 'mertua']

export function isFamilyRoleAllowed(role: string, gender: string, maritalStatus: string) {
  if (MALE_ONLY_ROLES.includes(role) && gender !== 'L') return false
  if (FEMALE_ONLY_ROLES.includes(role) && gender !== 'P') return false
  if (EVER_MARRIED_ROLES.includes(role) && maritalStatus === 'belum_kawin') return false

  return true
}

// Satu KK hanya punya satu Kepala Keluarga (sama dengan backend). Bila
// anggota lain sudah memilihnya, kembalikan siapa ("Anggota 1 (Budi)")
// untuk menandai pilihan itu di anggota ini.
export function familyHeadTakenBy(members: MemberForm[], index: number) {
  const holder = members.findIndex(
    (member, current) => current !== index && member.family_role === 'kepala_keluarga',
  )
  if (holder < 0) return undefined
  const name = members[holder].name.trim()

  return name ? `Anggota ${holder + 1} (${name})` : `Anggota ${holder + 1}`
}

export function useCitizenDataSubmission() {
  const [options, setOptions] = useState<SubmissionOptions | null>(null)
  const [optionsError, setOptionsError] = useState('')

  const [family, setFamily] = useState<FamilyForm>(INITIAL_FAMILY)
  const [members, setMembers] = useState<MemberForm[]>(() => [emptyMember()])
  const [applicantIndex, setApplicantIndex] = useState(0)
  const [kkPhoto, setKkPhoto] = useState<File | null>(null)
  const [facePhoto, setFacePhoto] = useState<Blob | null>(null)

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  const [token, setToken] = useState(readToken)
  const [status, setStatus] = useState<SubmissionStatusInfo | null>(null)
  const [statusLoading, setStatusLoading] = useState(false)
  const [statusError, setStatusError] = useState('')

  useEffect(() => {
    let cancelled = false

    getSubmissionOptions()
      .then((response) => {
        if (!cancelled) setOptions(response.data.data)
      })
      .catch(() => {
        if (!cancelled) setOptionsError('Pilihan isian gagal dimuat. Muat ulang halaman.')
      })

    return () => {
      cancelled = true
    }
  }, [])

  // Cek status dari perangkat lain: kode pengajuan + No KK (tidak disimpan).
  const [lookup, setLookup] = useState<{ code: string; no_kk: string } | null>(null)
  const [lookupError, setLookupError] = useState('')
  const [lookupLoading, setLookupLoading] = useState(false)

  const checkStatus = useCallback(async (claimToken: string) => {
    if (!claimToken) return

    setStatusLoading(true)
    setStatusError('')

    try {
      const response = await getSubmissionStatus({ token: claimToken })
      setStatus(response.data.data)
    } catch (error) {
      // Token tidak dikenal lagi: kembali ke form.
      if ((error as { response?: { status?: number } })?.response?.status === 404) {
        writeToken(null)
        setToken('')
        setStatus(null)
      } else {
        setStatusError(getApiErrorMessage(error, 'Status pengajuan gagal dimuat.'))
      }
    } finally {
      setStatusLoading(false)
    }
  }, [])

  const checkByCode = async (code: string, noKk: string) => {
    const credentials = { code: code.trim(), no_kk: noKk.replace(/\D/g, '') }

    if (!credentials.code || credentials.no_kk.length !== 16) {
      setLookupError('Isi kode pengajuan dan 16 digit No KK.')
      return
    }

    setLookupLoading(true)
    setLookupError('')

    try {
      const response = await getSubmissionStatus(credentials)
      setLookup(credentials)
      setStatus(response.data.data)
    } catch (error) {
      setLookupError(getApiErrorMessage(error, 'Status pengajuan gagal dimuat.'))
    } finally {
      setLookupLoading(false)
    }
  }

  const refreshLookup = async () => {
    if (!lookup) return

    setStatusLoading(true)
    setStatusError('')

    try {
      const response = await getSubmissionStatus(lookup)
      setStatus(response.data.data)
    } catch (error) {
      setStatusError(getApiErrorMessage(error, 'Status pengajuan gagal dimuat.'))
    } finally {
      setStatusLoading(false)
    }
  }

  useEffect(() => {
    // Status awal untuk token yang tersimpan dari kunjungan sebelumnya.
    if (token) void checkStatus(token)
    // Hanya saat halaman dibuka; token baru sudah membawa statusnya.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const updateFamily = (field: keyof FamilyForm, value: string) => {
    setFamily((previous) => {
      const next = {
        ...previous,
        [field]: field === 'no_kk' ? value.replace(/\D/g, '').slice(0, 16) : value,
      }

      return next as FamilyForm
    })
    setErrors((previous) => ({ ...previous, [field]: '' }))

    // Perorangan: satu orang saja.
    if (field === 'scope' && value === 'person') {
      setMembers((previous) => previous.slice(0, 1))
      setApplicantIndex(0)
    }
  }

  const updateMember = (index: number, field: keyof MemberForm, value: string | File | null) => {
    setMembers((previous) =>
      previous.map((member, current) => {
        if (current !== index) return member
        const next =
          field === 'nik' && typeof value === 'string'
            ? value.replace(/\D/g, '').slice(0, 16)
            : value

        const updated = { ...member, [field]: next }

        // Jenis kelamin/status perkawinan berubah: hubungan yang tidak
        // cocok lagi (mis. "Istri" lalu jenis kelamin laki-laki) dikosongkan.
        if (
          updated.family_role &&
          !isFamilyRoleAllowed(updated.family_role, updated.gender, updated.marital_status)
        ) {
          updated.family_role = ''
        }

        return updated
      }),
    )
    setErrors((previous) => ({ ...previous, [`members.${index}.${field}`]: '' }))
  }

  const addMember = () => {
    setMembers((previous) =>
      previous.length >= (options?.max_members ?? 15) ? previous : [...previous, emptyMember()],
    )
  }

  const removeMember = (index: number) => {
    setMembers((previous) => previous.filter((_, current) => current !== index))
    setApplicantIndex((previous) => {
      if (previous === index) return 0
      return previous > index ? previous - 1 : previous
    })
  }

  const validate = () => {
    const next: Record<string, string> = {}

    if (family.no_kk.length !== 16) next.no_kk = 'No KK harus 16 digit.'
    if (!family.family_address.trim()) next.family_address = 'Alamat wajib diisi.'
    if (!family.rt_id) next.rt_id = 'Pilih RT.'
    if (family.residency_type === 'pendatang' && !family.origin_region.trim()) {
      next.origin_region = 'Daerah asal wajib diisi untuk pendatang.'
    }
    if (!/^(\+62|62|0)8[0-9]{7,12}$/.test(family.phone)) {
      next.phone = 'Nomor HP tidak valid (contoh: 081234567890).'
    }
    if (!kkPhoto) next.kk_photo = 'Foto Kartu Keluarga wajib diunggah.'
    if (!facePhoto) next.face_photo = 'Ambil foto wajah Anda dengan kamera.'

    const niks = new Set<string>()
    members.forEach((member, index) => {
      const prefix = `members.${index}`
      if (member.nik.length !== 16) next[`${prefix}.nik`] = 'NIK harus 16 digit.'
      else if (niks.has(member.nik)) next[`${prefix}.nik`] = 'NIK anggota tidak boleh sama.'
      niks.add(member.nik)
      if (!member.name.trim()) next[`${prefix}.name`] = 'Nama wajib diisi.'
      if (!member.date_of_birth) next[`${prefix}.date_of_birth`] = 'Tanggal lahir wajib diisi.'
      if (!member.gender) next[`${prefix}.gender`] = 'Pilih jenis kelamin.'
      if (!member.marital_status) next[`${prefix}.marital_status`] = 'Pilih status perkawinan.'
      if (!member.family_role) next[`${prefix}.family_role`] = 'Pilih hubungan dalam keluarga.'
      if (requiresKtp(member) && !member.ktp_photo) {
        next[`${prefix}.ktp_photo`] =
          'Foto KTP wajib untuk usia 17 tahun ke atas atau yang pernah kawin.'
      }
    })

    if (family.scope === 'family') {
      const heads = members.filter((member) => member.family_role === 'kepala_keluarga').length
      if (heads !== 1) next.members = 'Pengajuan satu KK harus memuat tepat satu kepala keluarga.'
    }

    setErrors(next)

    return Object.keys(next).length === 0
  }

  const submit = async () => {
    if (submitting || !validate()) return false

    setSubmitting(true)

    try {
      const body = new FormData()
      Object.entries(family).forEach(([field, value]) => {
        if (field === 'origin_region' && family.residency_type !== 'pendatang') return
        body.append(field, value)
      })
      body.append('applicant_index', String(applicantIndex))
      if (kkPhoto) body.append('kk_photo', await shrinkImage(kkPhoto), 'kk.jpg')
      if (facePhoto) body.append('face_photo', facePhoto, 'wajah.jpg')

      for (const [index, member] of members.entries()) {
        for (const [field, value] of Object.entries(member)) {
          if (field === 'key' || field === 'ktp_photo' || value === '' || value === null) continue
          body.append(`members[${index}][${field}]`, value as string)
        }
        if (member.ktp_photo) {
          body.append(
            `members[${index}][ktp_photo]`,
            await shrinkImage(member.ktp_photo),
            'ktp.jpg',
          )
        }
      }

      const response = await submitCitizenData(body)
      writeToken(response.data.token)
      setToken(response.data.token)
      setStatus(response.data.data)
      notifySuccess('Pengajuan data berhasil dikirim.')

      return true
    } catch (error) {
      const fieldErrors = apiErrorBody(error)?.errors

      if (fieldErrors) {
        setErrors(
          Object.fromEntries(
            Object.entries(fieldErrors).map(([field, messages]) => [field, messages[0] ?? '']),
          ),
        )
      }
      setErrors((previous) => ({
        ...previous,
        general: notifyApiError(error, 'Pengajuan gagal dikirim. Silakan coba lagi.'),
      }))

      return false
    } finally {
      setSubmitting(false)
    }
  }

  // Mulai pengajuan baru (mis. setelah ditolak atau disetujui).
  const startOver = () => {
    writeToken(null)
    setToken('')
    setLookup(null)
    setStatus(null)
    setErrors({})
    setFacePhoto(null)
    setKkPhoto(null)
    setMembers((previous) => previous.map((member) => ({ ...member, ktp_photo: null })))
  }

  return {
    options,
    optionsError,
    family,
    members,
    applicantIndex,
    kkPhoto,
    facePhoto,
    errors,
    submitting,
    token,
    status,
    statusLoading,
    statusError,
    updateFamily,
    updateMember,
    addMember,
    removeMember,
    setApplicantIndex,
    setKkPhoto: (file: File | null) => {
      setKkPhoto(file)
      setErrors((previous) => ({ ...previous, kk_photo: '' }))
    },
    setFacePhoto: (photo: Blob | null) => {
      setFacePhoto(photo)
      setErrors((previous) => ({ ...previous, face_photo: '' }))
    },
    submit,
    // Status tampil untuk pengajuan di perangkat ini (token) atau hasil cek kode.
    showingStatus: Boolean(token || lookup),
    refreshStatus: () => (token ? checkStatus(token) : refreshLookup()),
    checkByCode,
    lookupError,
    lookupLoading,
    startOver,
  }
}
