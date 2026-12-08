import { createRef } from 'react'
import type { ComponentProps } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { partialFixture, present } from '@/test/fixtures'

import { getFamily, getFamilySocioeconomic, saveFamilySocioeconomic } from '../api'
import FamilyManagementPanel from './FamilyManagementPanel'
import type { FamilyManagementPanelHandle } from './FamilyManagementPanel'

vi.mock('../api', () => ({
  getFamily: vi.fn(),
  getFamilySocioeconomic: vi.fn(),
  saveFamilySocioeconomic: vi.fn(),
}))

const mockedGetFamily = vi.mocked(getFamily, { partial: true, deep: true })
const mockedGetSocioeconomic = vi.mocked(getFamilySocioeconomic, { partial: true, deep: true })
const mockedSaveSocioeconomic = vi.mocked(saveFamilySocioeconomic, { partial: true, deep: true })

const familyList = partialFixture<ComponentProps<typeof FamilyManagementPanel>['familyList']>({
  families: [
    {
      id: 'family-1',
      no_kk_masked: '************0001',
      head_of_family: { name: 'Kepala Rumah' },
      members_count: 3,
      family_address: 'Dusun Budiasih',
      family_status: 'aktif',
    },
  ],
  loading: false,
  error: '',
  totalItems: 1,
  searchFamilies: vi.fn(),
  wilayahFilter: {
    filters: { hamletId: '', rwId: '', rtId: '' },
    setFilter: vi.fn(),
    hamletOptions: [{ value: '1', label: 'Krajan' }],
    rwOptions: [{ value: '10', label: 'RW 1' }],
    rtOptions: [{ value: '100', label: 'RT 1 / RW 1' }],
  },
  currentPage: 1,
  setCurrentPage: vi.fn(),
  totalPages: 1,
  pageSize: 10,
  setPageSize: vi.fn(),
  addFamily: vi.fn(),
  editFamily: vi.fn(),
  removeFamily: vi.fn(),
})

function renderPanel(props: Partial<ComponentProps<typeof FamilyManagementPanel>> = {}) {
  render(
    <MemoryRouter>
      <FamilyManagementPanel familyList={familyList} {...props} />
    </MemoryRouter>,
  )
}

describe('FamilyManagementPanel', () => {
  it('filters the list by hamlet, RW, and RT like the citizen list', () => {
    renderPanel()

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter Dusun' }), {
      target: { value: '1' },
    })

    expect(familyList.wilayahFilter.setFilter).toHaveBeenCalledWith('hamletId', '1')
    expect(screen.getByRole('combobox', { name: 'Filter RW' })).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'Filter RT' })).toBeTruthy()
  })

  it('offers management actions to managers without the activity log for Kasi', () => {
    renderPanel({ canViewHistory: false })

    expect(screen.getByRole('button', { name: 'Edit KK' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hapus KK' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Riwayat perubahan' })).toBeNull()
  })

  it('leaves Tambah KK to the page header and opens the form through its ref', () => {
    const ref = createRef<FamilyManagementPanelHandle>()
    renderPanel({ ref })

    expect(screen.queryByRole('button', { name: /Tambah KK/ })).toBeNull()

    act(() => present(ref.current).openCreate())

    expect(screen.getByText('Tambah Kartu Keluarga')).toBeTruthy()
  })

  // Regresi: detail KK dulu tidak membawa members, jadi daftar ini tidak pernah tampil.
  it('lists the family members when editing a family', async () => {
    mockedGetFamily.mockResolvedValue({
      data: {
        data: {
          id: 'family-1',
          members: [
            {
              id: 'citizen-12',
              name: 'Asep',
              family_role: 'anak',
              gender: 'L',
              age: 12,
              religion: 'islam',
            },
            {
              id: 'citizen-13',
              name: 'Menantu Baru',
              family_role: null,
              gender: 'P',
              age: null,
              religion: null,
            },
            {
              id: 'citizen-11',
              name: 'Kepala Rumah',
              family_role: 'kepala_keluarga',
              gender: 'L',
              age: 45,
              religion: 'islam',
            },
          ],
        },
      },
    })
    renderPanel()

    fireEvent.click(screen.getByRole('button', { name: 'Edit KK' }))

    expect(await screen.findByText('Anggota KK')).toBeTruthy()
    expect(screen.getByText('3 orang')).toBeTruthy()

    // Tabel anggota: kepala keluarga dulu, anggota tanpa SHDK di akhir.
    const table = screen.getByRole('columnheader', { name: 'Hubungan (SHDK)' }).closest('table')!
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).getAllByRole('cell')[1].textContent)).toEqual([
      'Kepala Rumah',
      'Asep',
      'Menantu Baru',
    ])
    expect(within(rows[2]).getByText('Belum ditentukan')).toBeTruthy()

    // Kolom L/P, Umur, dan Agama; nilai kosong tampil "-".
    const genderAgeReligion = (row: HTMLElement) =>
      within(row)
        .getAllByRole('cell')
        .slice(2, 5)
        .map((cell) => cell.textContent)
    expect(rows.map(genderAgeReligion)).toEqual([
      ['L', '45 th', 'Islam'],
      ['L', '12 th', 'Islam'],
      ['P', '-', '-'],
    ])
    expect(within(rows[2]).getByTitle('Perempuan')).toBeTruthy()
  })

  describe('productive assets in the socioeconomic survey', () => {
    async function openSurvey(productiveAssets: unknown, props = {}) {
      mockedGetSocioeconomic.mockResolvedValue({
        data: { data: { water_source: 'pdam', productive_assets: productiveAssets } },
      })
      mockedSaveSocioeconomic.mockReset()
      mockedSaveSocioeconomic.mockResolvedValue({ data: { data: {} } })
      renderPanel(props)
      fireEvent.click(screen.getByRole('button', { name: /survei sosio-ekonomi/i }))
      await screen.findByText('Survei Sosio-Ekonomi')
    }
    const save = async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Simpan' }))
      await waitFor(() => expect(mockedSaveSocioeconomic).toHaveBeenCalledTimes(1))

      return mockedSaveSocioeconomic.mock.calls[0][1] as Record<string, unknown>
    }

    it('edits the assets row by row instead of as JSON', async () => {
      await openSurvey({ kendaraan: 'motor' })

      expect(await screen.findByDisplayValue('kendaraan')).toBe(
        screen.getByRole('combobox', { name: 'Jenis aset 1' }),
      )
      expect(screen.queryByText(/JSON/)).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'Tambah aset' }))
      fireEvent.change(screen.getByRole('combobox', { name: 'Jenis aset 2' }), {
        target: { value: 'Ternak' },
      })
      fireEvent.change(screen.getByRole('textbox', { name: 'Keterangan aset 2' }), {
        target: { value: '2 ekor sapi' },
      })

      expect((await save()).productive_assets).toEqual({
        kendaraan: 'motor',
        Ternak: '2 ekor sapi',
      })
    })

    it('keeps untouched assets out of the request so older data stays as it is', async () => {
      await openSurvey({ sawah: 2 })
      await screen.findByDisplayValue('sawah')

      fireEvent.change(screen.getByRole('combobox', { name: 'Sumber Air' }), {
        target: { value: 'sumur' },
      })

      const payload = await save()
      expect(payload.water_source).toBe('sumur')
      expect(payload).not.toHaveProperty('productive_assets')
    })

    it('clears the assets when every row is removed', async () => {
      await openSurvey({ kendaraan: 'motor' })
      await screen.findByDisplayValue('kendaraan')

      fireEvent.click(screen.getByRole('button', { name: 'Hapus aset 1' }))
      expect(screen.getByText('Belum ada aset produktif yang dicatat.')).toBeTruthy()

      expect((await save()).productive_assets).toBeNull()
    })

    it('names the problem instead of saving a type listed twice', async () => {
      await openSurvey({ Ternak: 'sapi' })
      await screen.findByDisplayValue('Ternak')

      fireEvent.click(screen.getByRole('button', { name: 'Tambah aset' }))
      fireEvent.change(screen.getByRole('combobox', { name: 'Jenis aset 2' }), {
        target: { value: 'ternak' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Simpan' }))

      // Pesannya tampil di modal, dekat tombol Simpan.
      const modal = screen.getByText('Survei Sosio-Ekonomi').closest('form')!
      expect((await within(modal).findByRole('alert')).textContent).toBe(
        'Jenis aset "ternak" tercantum lebih dari sekali.',
      )
      expect(mockedSaveSocioeconomic).not.toHaveBeenCalled()
    })

    it('only shows the assets to readers', async () => {
      await openSurvey(['sawah'], {
        canEdit: false,
        canViewSocioeconomic: true,
        canViewHistory: false,
      })

      // Teks biasa, bukan isian terkunci, agar keterangan panjang tetap terbaca.
      expect(await screen.findByText('sawah')).toBeTruthy()
      expect(screen.queryByRole('combobox', { name: 'Jenis aset 1' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Tambah aset' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Hapus aset 1' })).toBeNull()
    })
  })

  it('is read-only for Kaur TU & Umum', () => {
    renderPanel({ canEdit: false, canViewHistory: false })

    expect(screen.getByText('Kepala Rumah')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Tambah KK/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit KK' })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Aksi' })).toBeNull()
  })
})
