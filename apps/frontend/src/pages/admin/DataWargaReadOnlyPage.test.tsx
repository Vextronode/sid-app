import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ role: 'kaur_tu_umum' }))
const api = vi.hoisted(() => ({
  getCitizens: vi.fn(),
  getFamilies: vi.fn(),
  getFamilyOptions: vi.fn(),
}))

vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1', role: auth.role } }),
}))
vi.mock('@/components/layout/SiteFooter', () => ({ SiteFooter: (): null => null }))
vi.mock('@/features/data-warga/api', () => ({
  ...api,
  createFamily: vi.fn(),
  deleteFamily: vi.fn(),
  updateFamily: vi.fn(),
  getFamily: vi.fn(),
  getFamilySocioeconomic: vi.fn(),
  saveFamilySocioeconomic: vi.fn(),
}))
vi.mock('@/features/pekerjaan/api', () => ({
  getOccupations: () => Promise.resolve({ data: { data: [] } }),
}))
vi.mock('@/features/disabilitas-penyakit/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/disabilitas-penyakit/api')>()),
  getHealthConditions: () => Promise.resolve({ data: { data: [] } }),
}))
vi.mock('@/features/kelola-wilayah/api', () => ({
  getHamlets: () => Promise.resolve({ data: { data: [{ id: 1, name: 'Krajan' }] } }),
  getRws: () => Promise.resolve({ data: { data: [{ id: 10, number: '1', hamlet_id: 1 }] } }),
  getRts: () => Promise.resolve({ data: { data: [{ id: 100, number: '2', rw_id: 10 }] } }),
}))

import DataWargaReadOnlyPage from './DataWargaReadOnlyPage'
import { NIK_SEARCH_HINT, NIK_SEARCH_MESSAGES } from '@/features/data-warga/nikSearch'

const searchBox = () => screen.getByRole('textbox', { name: 'Cari nama atau NIK warga' })

function renderPage() {
  return render(
    <MemoryRouter>
      <DataWargaReadOnlyPage />
    </MemoryRouter>,
  )
}

// Filter wilayah saja (filter atribut penduduk tampil untuk semua peran).
const filterNames = () =>
  screen
    .queryAllByRole('combobox', { name: /^Filter (Dusun|RW|RT)$/ })
    .map((select) => select.getAttribute('aria-label'))

describe('DataWargaReadOnlyPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getCitizens.mockResolvedValue({
      data: { data: [{ id: 'c-1', name: 'Ani' }], meta: { total: 1 } },
    })
    api.getFamilies.mockResolvedValue({ data: { data: [], meta: { total: 0, last_page: 1 } } })
    api.getFamilyOptions.mockResolvedValue({ data: { data: [] } })
  })

  it.each([
    ['rt', []],
    ['rw', ['Filter RT']],
    ['kadus', ['Filter RW', 'Filter RT']],
    ['kepala_desa', ['Filter Dusun', 'Filter RW', 'Filter RT']],
    ['sekretaris_desa', ['Filter Dusun', 'Filter RW', 'Filter RT']],
    ['kaur_tu_umum', ['Filter Dusun', 'Filter RW', 'Filter RT']],
  ])('shows the area filters for %s', async (role, expected) => {
    auth.role = role
    renderPage()

    expect(await screen.findByText('Ani')).toBeInTheDocument()
    expect(filterNames()).toEqual(expected)
  })

  it('sends the chosen RT filter with the citizen list request', async () => {
    auth.role = 'rw'
    renderPage()

    await screen.findByRole('option', { name: 'RT 2 / RW 1' })
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter RT' }), {
      target: { value: '100' },
    })

    await waitFor(() =>
      expect(api.getCitizens).toHaveBeenLastCalledWith(expect.objectContaining({ rt_id: '100' })),
    )
  })

  it('lists active citizens by default and sends the chosen attribute filters', async () => {
    auth.role = 'rt'
    renderPage()

    await screen.findByText('Ani')
    expect(api.getCitizens).toHaveBeenLastCalledWith(expect.objectContaining({ is_active: '1' }))
    expect(screen.queryByRole('combobox', { name: 'Filter Kelompok Umur' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Filter lanjutan' }))

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter Kelompok Umur' }), {
      target: { value: 'adult_17' },
    })
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter Jenis Kelamin' }), {
      target: { value: 'L' },
    })

    await waitFor(() =>
      expect(api.getCitizens).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, age_min: 17, gender: 'L', is_active: '1' }),
      ),
    )
  })

  it('resets the area and attribute filters back to all', async () => {
    auth.role = 'kepala_desa'
    renderPage()

    await screen.findByRole('option', { name: 'Krajan' })
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter Dusun' }), {
      target: { value: '1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Filter lanjutan' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter Jenis Kelamin' }), {
      target: { value: 'P' },
    })
    await waitFor(() =>
      expect(api.getCitizens).toHaveBeenLastCalledWith(
        expect.objectContaining({ hamlet_id: '1', gender: 'P' }),
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Reset filter' }))

    expect(screen.getByRole('combobox', { name: 'Filter Dusun' })).toHaveValue('')
    await waitFor(() => {
      const lastParams = api.getCitizens.mock.lastCall?.[0]
      expect(lastParams).not.toHaveProperty('hamlet_id')
      expect(lastParams).not.toHaveProperty('gender')
      expect(lastParams).toMatchObject({ is_active: '1' })
    })
    expect(screen.getByRole('button', { name: 'Reset filter' })).toBeDisabled()
  })

  it('tells area officials the data is limited to their area', async () => {
    auth.role = 'kadus'
    renderPage()

    expect(
      await screen.findByText(
        'Halaman ini hanya untuk melihat data warga dan Kartu Keluarga di wilayah Anda.',
      ),
    ).toBeInTheDocument()
  })

  it('explains which NIK searches are possible', async () => {
    auth.role = 'rt'
    renderPage()

    expect(await screen.findByText(NIK_SEARCH_HINT)).toBeInTheDocument()
  })

  it('shows a message for a 9-digit NIK and does not send the request', async () => {
    auth.role = 'rt'
    renderPage()
    await screen.findByText('Ani')

    fireEvent.change(searchBox(), { target: { value: '320701150' } })

    expect(await screen.findByText(NIK_SEARCH_MESSAGES.prefixLength)).toBeInTheDocument()
    expect(searchBox()).toHaveAttribute('aria-invalid', 'true')
    expect(api.getCitizens).not.toHaveBeenCalledWith(
      expect.objectContaining({ search: '320701150' }),
    )
  })

  it('sends a 6-digit region code search', async () => {
    auth.role = 'rt'
    renderPage()
    await screen.findByText('Ani')

    fireEvent.change(searchBox(), { target: { value: '320701' } })

    await waitFor(() =>
      expect(api.getCitizens).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: '320701', page: 1 }),
      ),
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the error message returned by the API', async () => {
    auth.role = 'rt'
    api.getCitizens.mockImplementation((params: { search?: string }) =>
      params.search
        ? Promise.reject({ response: { data: { message: 'Pencarian ditolak server.' } } })
        : Promise.resolve({ data: { data: [{ id: 'c-1', name: 'Ani' }], meta: { total: 1 } } }),
    )
    renderPage()
    await screen.findByText('Ani')

    fireEvent.change(searchBox(), { target: { value: 'Budi' } })

    expect(await screen.findByText('Pencarian ditolak server.')).toBeInTheDocument()
  })

  it('shows the same family tab with area filters for RW', async () => {
    auth.role = 'rw'
    renderPage()

    fireEvent.click(screen.getByRole('tab', { name: 'Kartu Keluarga' }))

    expect(await screen.findByText('Daftar Kartu Keluarga (hanya lihat).')).toBeInTheDocument()
    expect(filterNames()).toEqual(['Filter RT'])
  })

  describe('survei sosio-ekonomi', () => {
    const family = {
      id: 'family-1',
      no_kk_masked: '************0001',
      head_of_family: { name: 'Kepala Rumah' },
      members_count: 3,
      family_address: 'Dusun Krajan',
      family_status: 'aktif',
    }

    async function openFamilyTab(role: string) {
      auth.role = role
      api.getFamilies.mockResolvedValue({
        data: { data: [family], meta: { total: 1, last_page: 1 } },
      })
      renderPage()
      fireEvent.click(screen.getByRole('tab', { name: 'Kartu Keluarga' }))
      await screen.findByText('Kepala Rumah')
    }

    it('lets Kaur TU & Umum view the survey without editing the family', async () => {
      await openFamilyTab('kaur_tu_umum')

      expect(screen.getByRole('button', { name: 'Lihat survei sosio-ekonomi' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Edit KK' })).not.toBeInTheDocument()
    })

    it.each(['rt', 'rw', 'kadus', 'kepala_desa', 'sekretaris_desa'])(
      'hides the survey from %s',
      async (role) => {
        await openFamilyTab(role)

        expect(
          screen.queryByRole('button', { name: /survei sosio-ekonomi/i }),
        ).not.toBeInTheDocument()
      },
    )
  })
})
