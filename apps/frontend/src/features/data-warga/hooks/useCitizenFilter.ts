import { useMemo, useState } from 'react'

/**
 * Filter atribut Data Penduduk (di luar pencarian dan wilayah) untuk
 * GET /api/citizens. Nilai '' = semua. Umur dipilih lewat kelompok cepat
 * (AGE_PRESETS) atau 'custom' dengan ageMin/ageMax sendiri.
 */
export type CitizenFilters = {
  agePreset: string
  ageMin: string
  ageMax: string
  gender: string
  familyHead: string
  domicileStatus: string
  isActive: string
  maritalStatus: string
  lastEducation: string
  occupationId: string
  hasFamily: string
  // 'any' (ada apa pun), 'none' (tidak ada), atau id katalog.
  healthCondition: string
}

export type AgePreset = { value: string; label: string; min?: number; max?: number }

// Hanya satu kelompok aktif sekaligus, jadi rentang yang bersinggungan
// (mis. 6–17 dan ≥17) tidak membuat warga terhitung ganda. Batas inklusif:
// "Di bawah 17" = 0–16, warga yang berulang tahun ke-17 hari ini masuk "17 ke atas".
export const AGE_PRESETS: AgePreset[] = [
  { value: 'under_17', label: 'Di bawah 17 tahun', max: 16 },
  { value: 'adult_17', label: '17 tahun ke atas', min: 17 },
  { value: 'toddler', label: 'Balita (0–5)', min: 0, max: 5 },
  { value: 'school', label: 'Usia sekolah (6–17)', min: 6, max: 17 },
  { value: 'adult', label: 'Dewasa (18–59)', min: 18, max: 59 },
  { value: 'elderly', label: 'Lansia (60+)', min: 60 },
  { value: 'custom', label: 'Rentang kustom' },
]

// Daftar penduduk dibuka dengan penduduk aktif saja; "Semua" tetap bisa dipilih.
export const DEFAULT_CITIZEN_FILTERS: CitizenFilters = {
  agePreset: '',
  ageMin: '',
  ageMax: '',
  gender: '',
  familyHead: '',
  domicileStatus: '',
  isActive: '1',
  maritalStatus: '',
  lastEducation: '',
  occupationId: '',
  hasFamily: '',
  healthCondition: '',
}

// Batas umur yang dikirim untuk kelompok terpilih; kustom yang belum
// lengkap atau terbalik tidak dikirim.
function ageRange(filters: CitizenFilters): { age_min?: number; age_max?: number } {
  if (filters.agePreset === 'custom') {
    const min = filters.ageMin === '' ? undefined : Number(filters.ageMin)
    const max = filters.ageMax === '' ? undefined : Number(filters.ageMax)
    if (min !== undefined && max !== undefined && max < min) return {}

    return {
      ...(min !== undefined ? { age_min: min } : {}),
      ...(max !== undefined ? { age_max: max } : {}),
    }
  }

  const preset = AGE_PRESETS.find((item) => item.value === filters.agePreset)
  if (!preset) return {}

  return {
    ...(preset.min !== undefined ? { age_min: preset.min } : {}),
    ...(preset.max !== undefined ? { age_max: preset.max } : {}),
  }
}

export function citizenFilterParams(filters: CitizenFilters): Record<string, string | number> {
  const optional = (key: string, value: string) => (value ? { [key]: value } : {})

  return {
    ...ageRange(filters),
    ...optional('gender', filters.gender),
    ...optional('family_head', filters.familyHead),
    ...optional('domicile_status', filters.domicileStatus),
    ...optional('is_active', filters.isActive),
    ...optional('marital_status', filters.maritalStatus),
    ...optional('last_education', filters.lastEducation),
    ...optional('occupation_id', filters.occupationId),
    ...optional('has_family', filters.hasFamily),
    ...optional('health_condition', filters.healthCondition),
  }
}

/** Rentang kustom terbalik: pesannya tampil dan rentang tidak dikirim. */
export function customAgeError(filters: CitizenFilters): string | null {
  if (filters.agePreset !== 'custom' || filters.ageMin === '' || filters.ageMax === '') return null

  return Number(filters.ageMax) < Number(filters.ageMin)
    ? 'Umur maksimal harus sama dengan atau lebih dari umur minimal.'
    : null
}

/**
 * State filter atribut beserta `params` siap kirim. onChange (opsional)
 * dipanggil setiap filter berubah, mis. untuk kembali ke halaman 1.
 */
export function useCitizenFilter(onChange?: () => void) {
  const [filters, setFilters] = useState<CitizenFilters>(DEFAULT_CITIZEN_FILTERS)

  const setFilter = (key: keyof CitizenFilters, value: string) => {
    setFilters((current) => {
      if (key !== 'agePreset') return { ...current, [key]: value }

      // Ganti kelompok umur: rentang kustom lama dibuang.
      return { ...current, agePreset: value, ageMin: '', ageMax: '' }
    })
    onChange?.()
  }

  const reset = () => {
    setFilters(DEFAULT_CITIZEN_FILTERS)
    onChange?.()
  }

  const params = useMemo(() => citizenFilterParams(filters), [filters])

  // Jumlah filter yang berbeda dari bawaan (ageMin/ageMax dihitung lewat agePreset).
  const activeCount = (Object.keys(filters) as (keyof CitizenFilters)[]).filter(
    (key) => key !== 'ageMin' && key !== 'ageMax' && filters[key] !== DEFAULT_CITIZEN_FILTERS[key],
  ).length

  return { filters, setFilter, reset, params, activeCount, ageError: customAgeError(filters) }
}

export type CitizenFilterState = ReturnType<typeof useCitizenFilter>
