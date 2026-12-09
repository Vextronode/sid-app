import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CitizenFilterPanel } from './CitizenFilterPanel'
import {
  DEFAULT_CITIZEN_FILTERS,
  citizenFilterParams,
  useCitizenFilter,
} from '../hooks/useCitizenFilter'

const occupations = vi.hoisted(() => ({
  getOccupations: vi.fn(() =>
    Promise.resolve({ data: { data: [{ id: 7, name: 'Petani', is_active: true }] } }),
  ),
}))

vi.mock('@/features/pekerjaan/api', () => occupations)
vi.mock('@/features/disabilitas-penyakit/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/disabilitas-penyakit/api')>()),
  getHealthConditions: () =>
    Promise.resolve({
      data: {
        data: [
          { id: 3, category: 'disabilitas', name: 'Disabilitas Fisik', is_active: true },
          { id: 9, category: 'penyakit', name: 'Asma', is_active: true },
        ],
      },
    }),
}))

function Harness({
  onChange,
  wilayahActiveCount = 0,
  onResetWilayah = () => {},
}: {
  onChange?: () => void
  wilayahActiveCount?: number
  onResetWilayah?: () => void
}) {
  const state = useCitizenFilter(onChange)
  return (
    <>
      <CitizenFilterPanel
        {...state}
        wilayahActiveCount={wilayahActiveCount}
        onResetWilayah={onResetWilayah}
      />
      <output data-testid="params">{JSON.stringify(state.params)}</output>
    </>
  )
}

const openAdvanced = () => fireEvent.click(screen.getByRole('button', { name: /^Filter lanjutan/ }))
const resetButton = () => screen.getByRole('button', { name: 'Reset filter' })

const params = () => JSON.parse(screen.getByTestId('params').textContent ?? '{}')

describe('citizenFilterParams', () => {
  it('hanya mengirim penduduk aktif secara bawaan', () => {
    expect(citizenFilterParams(DEFAULT_CITIZEN_FILTERS)).toEqual({ is_active: '1' })
  })

  it.each([
    ['under_17', { age_max: 16 }],
    ['adult_17', { age_min: 17 }],
    ['toddler', { age_min: 0, age_max: 5 }],
    ['school', { age_min: 6, age_max: 17 }],
    ['adult', { age_min: 18, age_max: 59 }],
    ['elderly', { age_min: 60 }],
  ])('kelompok umur %s menjadi batas umur inklusif', (agePreset, expected) => {
    expect(citizenFilterParams({ ...DEFAULT_CITIZEN_FILTERS, agePreset, isActive: '' })).toEqual(
      expected,
    )
  })

  it('rentang kustom terbalik tidak dikirim', () => {
    const filters = { ...DEFAULT_CITIZEN_FILTERS, agePreset: 'custom', ageMin: '30', ageMax: '20' }
    expect(citizenFilterParams(filters)).toEqual({ is_active: '1' })
  })
})

describe('CitizenFilterPanel', () => {
  it('menyembunyikan filter atribut di filter lanjutan dan menonaktifkan Reset bila semua bawaan', () => {
    render(<Harness />)

    expect(screen.queryByLabelText('Filter Kelompok Umur')).not.toBeInTheDocument()
    expect(resetButton()).toBeDisabled()

    openAdvanced()
    expect(screen.getByLabelText('Filter Kelompok Umur')).toBeInTheDocument()
    expect(screen.getByLabelText('Filter Kepemilikan KK')).toBeInTheDocument()
  })

  it('Reset juga mengosongkan filter Dusun/RW/RT', () => {
    const onResetWilayah = vi.fn()
    render(<Harness wilayahActiveCount={2} onResetWilayah={onResetWilayah} />)

    expect(screen.getByText('2 filter aktif')).toBeInTheDocument()
    fireEvent.click(resetButton())

    expect(onResetWilayah).toHaveBeenCalledTimes(1)
    expect(params()).toEqual({ is_active: '1' })
  })

  it('memetakan pilihan ke param API dan kembali ke halaman 1 setiap berubah', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    openAdvanced()

    fireEvent.change(screen.getByLabelText('Filter Kelompok Umur'), {
      target: { value: 'under_17' },
    })
    fireEvent.change(screen.getByLabelText('Filter Jenis Kelamin'), { target: { value: 'P' } })
    fireEvent.change(screen.getByLabelText('Filter Status dalam KK'), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText('Filter Status Domisili'), { target: { value: 'tki' } })
    fireEvent.change(screen.getByLabelText('Filter Status Penduduk'), { target: { value: '' } })

    expect(params()).toEqual({ age_max: 16, gender: 'P', family_head: '0', domicile_status: 'tki' })
    expect(onChange).toHaveBeenCalledTimes(5)
    expect(screen.getByText('5 filter aktif')).toBeInTheDocument()
  })

  it('rentang kustom memakai umur minimal dan maksimal, dan memberi tahu bila terbalik', () => {
    render(<Harness />)
    openAdvanced()

    fireEvent.change(screen.getByLabelText('Filter Kelompok Umur'), { target: { value: 'custom' } })
    fireEvent.change(screen.getByLabelText('Umur minimal'), { target: { value: '20' } })
    fireEvent.change(screen.getByLabelText('Umur maksimal'), { target: { value: '30' } })
    expect(params()).toMatchObject({ age_min: 20, age_max: 30 })

    fireEvent.change(screen.getByLabelText('Umur maksimal'), { target: { value: '10' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Umur maksimal')
    expect(params()).not.toHaveProperty('age_min')
  })

  it('filter lanjutan memuat pekerjaan dan reset kembali ke bawaan', async () => {
    render(<Harness />)

    openAdvanced()
    await waitFor(() => expect(screen.getByRole('option', { name: 'Petani' })).toBeInTheDocument())

    fireEvent.change(screen.getByLabelText('Filter Pekerjaan'), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('Filter Kepemilikan KK'), { target: { value: '0' } })
    expect(params()).toEqual({ is_active: '1', occupation_id: '7', has_family: '0' })

    fireEvent.click(resetButton())
    expect(params()).toEqual({ is_active: '1' })
    expect(screen.queryByText(/filter aktif/)).not.toBeInTheDocument()
  })

  it('filter disabilitas/penyakit: ada apa pun, tidak ada, atau satu item katalog', async () => {
    render(<Harness />)
    openAdvanced()

    const select = screen.getByLabelText('Filter Disabilitas/Penyakit')
    await waitFor(() => expect(screen.getByRole('option', { name: 'Asma' })).toBeInTheDocument())
    expect(screen.getByRole('group', { name: 'Disabilitas' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Penyakit' })).toBeInTheDocument()

    fireEvent.change(select, { target: { value: 'any' } })
    expect(params()).toEqual({ is_active: '1', health_condition: 'any' })

    fireEvent.change(select, { target: { value: '9' } })
    expect(params()).toEqual({ is_active: '1', health_condition: '9' })

    fireEvent.change(select, { target: { value: 'none' } })
    expect(params()).toEqual({ is_active: '1', health_condition: 'none' })
  })

  it('mengganti kelompok umur membuang rentang kustom lama', () => {
    const { result } = renderHook(() => useCitizenFilter())

    act(() => result.current.setFilter('agePreset', 'custom'))
    act(() => result.current.setFilter('ageMin', '40'))
    act(() => result.current.setFilter('agePreset', 'elderly'))

    expect(result.current.filters.ageMin).toBe('')
    expect(result.current.params).toEqual({ age_min: 60, is_active: '1' })
  })
})
