/**
 * "Filter lanjutan" Data Penduduk, di bawah baris pencarian + Dusun/RW/RT:
 * kelompok umur, jenis kelamin, status dalam KK, status domisili, status
 * penduduk, perkawinan, pendidikan, pekerjaan, kepemilikan KK, dan
 * disabilitas/penyakit. Tombol
 * Reset mengembalikan filter wilayah dan atribut ke bawaan. Datanya dari
 * useCitizenFilter; daftar dibatasi backend ke cakupan peran.
 */
import { useEffect, useState } from 'react'
import { getOccupations } from '@/features/pekerjaan/api'
import {
  HEALTH_CONDITION_CATEGORIES,
  getHealthConditions,
} from '@/features/disabilitas-penyakit/api'
import {
  DOMICILE_STATUS_LABELS,
  GENDER_LABELS,
  LAST_EDUCATION_LABELS,
  MARITAL_STATUS_LABELS,
  optionsOf,
} from '@/shared/lib/labels'
import { AGE_PRESETS } from '../hooks/useCitizenFilter'
import type { CitizenFilters, CitizenFilterState } from '../hooks/useCitizenFilter'

type Option = { value: string; label: string }

type SelectField = {
  key: keyof CitizenFilters
  label: string
  all: string
  options: Option[]
  // Pilihan berkelompok (<optgroup>) setelah options.
  groups?: { label: string; options: Option[] }[]
}

const MAIN_FIELDS: SelectField[] = [
  {
    key: 'agePreset',
    label: 'Kelompok Umur',
    all: 'Semua Umur',
    options: AGE_PRESETS.map(({ value, label }) => ({ value, label })),
  },
  { key: 'gender', label: 'Jenis Kelamin', all: 'Semua', options: optionsOf(GENDER_LABELS) },
  {
    key: 'familyHead',
    label: 'Status dalam KK',
    all: 'Semua',
    options: [
      { value: '1', label: 'Kepala Keluarga' },
      { value: '0', label: 'Anggota Keluarga' },
    ],
  },
  {
    key: 'domicileStatus',
    label: 'Status Domisili',
    all: 'Semua',
    options: optionsOf(DOMICILE_STATUS_LABELS),
  },
  {
    key: 'isActive',
    label: 'Status Penduduk',
    all: 'Semua',
    options: [
      { value: '1', label: 'Aktif' },
      { value: '0', label: 'Nonaktif (pindah/meninggal)' },
    ],
  },
]

function FilterSelect({
  field,
  value,
  onChange,
}: {
  field: SelectField
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="sid-operator-filter-field">
      <p>{field.label}</p>
      <select
        aria-label={`Filter ${field.label}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{field.all}</option>
        {field.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
        {field.groups?.map((group) =>
          group.options.length > 0 ? (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ) : null,
        )}
      </select>
    </div>
  )
}

type CitizenFilterPanelProps = CitizenFilterState & {
  // Jumlah filter Dusun/RW/RT yang terisi dan pengosongnya, supaya tombol
  // Reset mengembalikan semua filter (wilayah dan atribut) ke bawaan.
  wilayahActiveCount: number
  onResetWilayah: () => void
}

export function CitizenFilterPanel({
  filters,
  setFilter,
  reset,
  activeCount,
  ageError,
  wilayahActiveCount,
  onResetWilayah,
}: CitizenFilterPanelProps) {
  // Filter atribut ada di "Filter lanjutan"; terbuka sendiri bila ada yang terisi.
  const [showAdvanced, setShowAdvanced] = useState(activeCount > 0)
  const [occupations, setOccupations] = useState<Option[]>([])
  const [healthGroups, setHealthGroups] = useState<{ label: string; options: Option[] }[]>([])
  const totalActive = activeCount + wilayahActiveCount

  // Pilihan pekerjaan baru dimuat saat filter lanjutan dibuka.
  useEffect(() => {
    if (!showAdvanced || occupations.length > 0) return

    let active = true
    getOccupations()
      .then((response) => {
        if (!active) return
        setOccupations(
          (response.data?.data ?? []).map((item) => ({ value: String(item.id), label: item.name })),
        )
      })
      .catch((err) => console.error('GET OCCUPATIONS ERROR', err))

    return () => {
      active = false
    }
  }, [showAdvanced, occupations.length])

  // Katalog Disabilitas & Penyakit (item aktif), dikelompokkan per kategori.
  useEffect(() => {
    if (!showAdvanced || healthGroups.length > 0) return

    let active = true
    getHealthConditions()
      .then((response) => {
        if (!active) return
        const items = response.data?.data ?? []
        setHealthGroups(
          HEALTH_CONDITION_CATEGORIES.map((category) => ({
            label: category.label,
            options: items
              .filter((item) => item.category === category.value)
              .map((item) => ({ value: String(item.id), label: item.name })),
          })),
        )
      })
      .catch((err) => console.error('GET HEALTH CONDITIONS ERROR', err))

    return () => {
      active = false
    }
  }, [showAdvanced, healthGroups.length])

  const extraFields: SelectField[] = [
    {
      key: 'maritalStatus',
      label: 'Status Perkawinan',
      all: 'Semua',
      options: optionsOf(MARITAL_STATUS_LABELS),
    },
    {
      key: 'lastEducation',
      label: 'Pendidikan Terakhir',
      all: 'Semua',
      options: optionsOf(LAST_EDUCATION_LABELS),
    },
    { key: 'occupationId', label: 'Pekerjaan', all: 'Semua', options: occupations },
    {
      key: 'hasFamily',
      label: 'Kepemilikan KK',
      all: 'Semua',
      options: [
        { value: '1', label: 'Sudah masuk KK' },
        { value: '0', label: 'Belum masuk KK' },
      ],
    },
    {
      key: 'healthCondition',
      label: 'Disabilitas/Penyakit',
      all: 'Semua',
      options: [
        { value: 'any', label: 'Ada (apa pun)' },
        { value: 'none', label: 'Tidak ada' },
      ],
      groups: healthGroups,
    },
  ]

  const resetAll = () => {
    reset()
    onResetWilayah()
  }

  return (
    <div className="citizen-filter-panel">
      <div className="citizen-filter-actions">
        <button
          type="button"
          className="citizen-filter-link"
          aria-expanded={showAdvanced}
          aria-controls="citizen-advanced-filters"
          onClick={() => setShowAdvanced((open) => !open)}
        >
          {showAdvanced ? 'Sembunyikan filter lanjutan' : 'Filter lanjutan'}
          {!showAdvanced && activeCount > 0 ? ` (${activeCount})` : ''}
        </button>
        {totalActive > 0 && (
          <span className="citizen-filter-count">{totalActive} filter aktif</span>
        )}
        <button
          type="button"
          className="sid-button sid-button-outline citizen-filter-reset"
          disabled={totalActive === 0}
          onClick={resetAll}
        >
          Reset filter
        </button>
      </div>

      {showAdvanced && (
        <div id="citizen-advanced-filters" className="sid-operator-filter-grid citizen-filter-grid">
          {[...MAIN_FIELDS, ...extraFields].map((field) => (
            <FilterSelect
              key={field.key}
              field={field}
              value={filters[field.key]}
              onChange={(value) => setFilter(field.key, value)}
            />
          ))}

          {filters.agePreset === 'custom' && (
            <div className="sid-operator-filter-field citizen-filter-age-range">
              <p>Rentang Umur (tahun)</p>
              <div>
                <input
                  type="number"
                  min={0}
                  max={150}
                  inputMode="numeric"
                  placeholder="Min"
                  aria-label="Umur minimal"
                  value={filters.ageMin}
                  onChange={(event) => setFilter('ageMin', event.target.value)}
                />
                <span aria-hidden="true">–</span>
                <input
                  type="number"
                  min={0}
                  max={150}
                  inputMode="numeric"
                  placeholder="Maks"
                  aria-label="Umur maksimal"
                  value={filters.ageMax}
                  onChange={(event) => setFilter('ageMax', event.target.value)}
                />
              </div>
              {ageError && (
                <small className="sid-operator-search-error" role="alert">
                  {ageError}
                </small>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
