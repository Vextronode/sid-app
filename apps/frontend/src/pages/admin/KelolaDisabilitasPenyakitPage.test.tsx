import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  getHealthConditions: vi.fn(),
  createHealthCondition: vi.fn(),
  updateHealthCondition: vi.fn(),
  deleteHealthCondition: vi.fn(),
}))
const { confirmDialog, notifySuccess } = vi.hoisted(() => ({
  confirmDialog: vi.fn(),
  notifySuccess: vi.fn(),
}))

vi.mock('@/features/disabilitas-penyakit/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/disabilitas-penyakit/api')>()),
  ...api,
}))
vi.mock('@/components/layout/SiteFooter', () => ({ SiteFooter: (): null => null }))
vi.mock('@/shared/lib/dialog', () => ({ confirmDialog, currentDialog: (): null => null }))
vi.mock('@/shared/lib/toast', () => ({ notifySuccess, notifyError: vi.fn() }))

import KelolaDisabilitasPenyakitPage from './KelolaDisabilitasPenyakitPage'
import { present } from '@/test/fixtures'

const FISIK = {
  id: 1,
  category: 'disabilitas',
  name: 'Disabilitas Fisik',
  sort_order: 1,
  is_active: true,
  citizens_count: 2,
}
const ASMA = {
  id: 2,
  category: 'penyakit',
  name: 'Asma',
  sort_order: 1,
  is_active: true,
  citizens_count: 0,
}

describe('KelolaDisabilitasPenyakitPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getHealthConditions.mockResolvedValue({ data: { data: [FISIK, ASMA] } })
    api.createHealthCondition.mockResolvedValue({})
    api.updateHealthCondition.mockResolvedValue({})
    api.deleteHealthCondition.mockResolvedValue({})
  })

  it('lists both categories and filters by category', async () => {
    const user = userEvent.setup()
    render(<KelolaDisabilitasPenyakitPage />)

    expect(await screen.findByText('Disabilitas Fisik')).toBeInTheDocument()
    expect(screen.getByText('Asma')).toBeInTheDocument()
    expect(api.getHealthConditions).toHaveBeenCalledWith({ includeInactive: true })

    await user.selectOptions(screen.getByLabelText('Kategori'), 'penyakit')

    expect(screen.queryByText('Disabilitas Fisik')).not.toBeInTheDocument()
    expect(screen.getByText('Asma')).toBeInTheDocument()
  })

  it('creates an item with its category', async () => {
    const user = userEvent.setup()
    render(<KelolaDisabilitasPenyakitPage />)

    await screen.findByText('Asma')
    await user.click(screen.getByRole('button', { name: /Tambah Data/ }))

    const dialog = present(
      screen.getByRole('heading', { name: /Tambah/ }).closest<HTMLElement>('.sid-wilayah-modal'),
    )
    await user.selectOptions(within(dialog).getByLabelText('Kategori'), 'penyakit')
    await user.type(within(dialog).getByLabelText('Nama'), '  Hipertensi ')
    await user.click(within(dialog).getByRole('button', { name: 'Simpan' }))

    await waitFor(() =>
      expect(api.createHealthCondition).toHaveBeenCalledWith({
        category: 'penyakit',
        name: 'Hipertensi',
      }),
    )
    expect(notifySuccess).toHaveBeenCalledWith('Data berhasil ditambahkan.')
  })

  it('deactivates from its row after confirmation', async () => {
    confirmDialog.mockResolvedValue(true)
    const user = userEvent.setup()
    render(<KelolaDisabilitasPenyakitPage />)

    const row = (await screen.findByText('Asma')).closest('tr')
    await user.click(within(present(row)).getByRole('button', { name: 'Nonaktifkan Asma' }))

    await waitFor(() =>
      expect(api.updateHealthCondition).toHaveBeenCalledWith(2, { is_active: false }),
    )
    expect(notifySuccess).toHaveBeenCalledWith('"Asma" berhasil dinonaktifkan.')
  })

  it('shows the backend message when the item is still used', async () => {
    confirmDialog.mockResolvedValue(true)
    api.deleteHealthCondition.mockRejectedValue({
      response: { status: 409, data: { message: 'Masih dipakai 2 warga; nonaktifkan saja.' } },
    })
    const user = userEvent.setup()
    render(<KelolaDisabilitasPenyakitPage />)

    const row = (await screen.findByText('Disabilitas Fisik')).closest('tr')
    await user.click(within(present(row)).getByRole('button', { name: 'Hapus Disabilitas Fisik' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Masih dipakai 2 warga')
  })
})
