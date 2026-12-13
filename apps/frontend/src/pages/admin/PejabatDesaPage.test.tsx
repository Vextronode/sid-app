import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  demotePerangkatDesa: vi.fn(),
  deleteOfficialPhoto: vi.fn(),
  deletePerangkatDesa: vi.fn(),
  findOfficialCandidate: vi.fn(),
  getOfficialPositionTypes: vi.fn(),
  getPerangkatDesa: vi.fn(),
  promotePerangkatDesa: vi.fn(),
  rotatePerangkatDesa: vi.fn(),
  uploadOfficialPhoto: vi.fn(),
}))

const wilayahApi = vi.hoisted(() => ({
  getRts: vi.fn(),
  getRws: vi.fn(),
  getHamlets: vi.fn(),
}))

vi.mock('@/features/profil-desa-admin/api', () => api)
vi.mock('@/features/kelola-wilayah/api', () => wilayahApi)
vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'staf-1', role: 'staf_sid' } }),
}))
vi.mock('@/components/layout/SiteFooter', () => ({ SiteFooter: (): null => null }))

const toast = vi.hoisted(() => ({
  notifySuccess: vi.fn(),
  notifyError: vi.fn(),
  notifyWarning: vi.fn(),
}))
vi.mock('@/shared/lib/toast', () => toast)

// Pemotong foto diganti tombol yang langsung memakai berkas pilihan.
vi.mock('@/components/ui/PhotoCropDialog', () => ({
  PhotoCropDialog: ({ source, onConfirm }: { source: File; onConfirm: (file: File) => void }) => (
    <button type="button" onClick={() => onConfirm(source)}>
      Pakai foto
    </button>
  ),
}))

import PejabatDesaPage from './PejabatDesaPage'
import { present } from '@/test/fixtures'

const official = (overrides: Record<string, unknown>) => ({
  id: Math.random(),
  is_active: true,
  rt_id: null as number | null,
  rw_id: null as number | null,
  hamlet_id: null as number | null,
  citizen: { name: 'Pejabat' },
  ...overrides,
})

const ACCOUNT_POSITIONS = [
  { code: 'kepala_desa', label: 'Kepala Desa', scope: null },
  { code: 'sekretaris_desa', label: 'Sekretaris Desa', scope: null },
  { code: 'rt', label: 'Ketua RT', scope: 'rt_id' },
  { code: 'staf_sid', label: 'Staf SIDUTama', scope: null },
]

const POSITION_TYPES = [
  { id: 1, code: 'kasi_trantib', label: 'Kasi Trantib', is_active: true, is_single_occupant: true },
  { id: 2, code: 'staf_umum', label: 'Staf Umum', is_active: true, is_single_occupant: false },
]

const OFFICIALS = [
  official({
    position: 'kepala_desa',
    position_label: 'Kepala Desa',
    citizen: { name: 'Budi Santoso' },
  }),
  official({ position: 'staf_sid', position_label: 'Staf SIDUTama', citizen: { name: 'Andi' } }),
  official({
    position: 'rt',
    position_label: 'Ketua RT',
    rt_id: 11,
    rw_id: 5,
    citizen: { name: 'Ahmad' },
  }),
  official({ position: 'kasi_trantib', position_label: 'Kasi Trantib', citizen: { name: 'Siti' } }),
  official({ position: 'staf_umum', position_label: 'Staf Umum' }),
  // Riwayat tidak menahan jabatan.
  official({ position: 'sekretaris_desa', position_label: 'Sekretaris Desa', is_active: false }),
]

const openPromotion = async () => {
  const user = userEvent.setup()
  render(<PejabatDesaPage />)
  await user.click(await screen.findByRole('button', { name: /Tetapkan Pejabat/ }))
  return { user, dialog: screen.getByRole('heading', { name: 'Tetapkan Pejabat' }).closest('form') }
}

const option = (scope: HTMLElement, name: string) => within(scope).getByRole('option', { name })

describe('PejabatDesaPage - Tetapkan Pejabat', () => {
  beforeEach(() => {
    api.getPerangkatDesa.mockResolvedValue({ data: { data: OFFICIALS } })
    api.getOfficialPositionTypes.mockResolvedValue({
      data: { data: POSITION_TYPES, account_positions: ACCOUNT_POSITIONS },
    })
    wilayahApi.getRts.mockResolvedValue({
      data: {
        data: [
          { id: 11, number: '001', rw_id: 5 },
          { id: 12, number: '002', rw_id: 5 },
        ],
      },
    })
    wilayahApi.getRws.mockResolvedValue({ data: { data: [{ id: 5, number: '001' }] } })
    wilayahApi.getHamlets.mockResolvedValue({ data: { data: [{ id: 3, name: 'Patrol' }] } })
  })

  it('groups single positions that are already held, with their holder, after the free ones', async () => {
    const { dialog } = await openPromotion()
    const scope = present(dialog)

    for (const name of [
      'Kepala Desa - Budi Santoso',
      'Staf SIDUTama - Andi',
      'Kasi Trantib (tanpa akun) - Siti',
    ]) {
      const held = option(scope, name)
      expect(held).toBeDisabled()
      expect(held).toHaveClass('sid-option-taken')
      expect(held.closest('optgroup')).toHaveProperty(
        'label',
        'Sudah dijabat (ganti lewat tombol Rotasi)',
      )
    }

    expect(option(scope, 'Sekretaris Desa')).toBeEnabled()
    expect(option(scope, 'Staf Umum (tanpa akun)')).toBeEnabled()
    // Jabatan berwilayah dicek per wilayah, bukan per jabatan.
    expect(option(scope, 'Ketua RT')).toBeEnabled()

    const positions = within(scope).getByRole('combobox', { name: /Jabatan/ }) as HTMLSelectElement
    expect([...positions.options].map((item) => item.textContent)).toEqual([
      'Pilih jabatan',
      'Sekretaris Desa',
      'Ketua RT',
      'Staf Umum (tanpa akun)',
      'Kepala Desa - Budi Santoso',
      'Staf SIDUTama - Andi',
      'Kasi Trantib (tanpa akun) - Siti',
    ])
  })

  it('disables areas that already have an active holder', async () => {
    const { user, dialog } = await openPromotion()

    await user.selectOptions(
      within(present(dialog)).getByRole('combobox', { name: /Jabatan/ }),
      'rt',
    )

    // Dusun -> RW -> RT diambil per tingkat; hanya tingkat RT yang dicek.
    const scope = present(dialog)
    await screen.findAllByRole('option', { name: 'Patrol' })
    await user.selectOptions(within(scope).getByRole('combobox', { name: /Dusun/ }), '3')
    await within(scope).findByRole('option', { name: 'RW 001' })
    await user.selectOptions(within(scope).getByRole('combobox', { name: /^RW/ }), '5')

    const held = await within(scope).findByRole('option', { name: 'RT 001 - Ahmad' })
    expect(held).toBeDisabled()
    expect(held.closest('optgroup')).toHaveProperty(
      'label',
      'Sudah dijabat (ganti lewat tombol Rotasi)',
    )
    expect(option(scope, 'RT 002')).toBeEnabled()
  })

  it('groups dusun that already have a Kepala Dusun', async () => {
    api.getOfficialPositionTypes.mockResolvedValue({
      data: {
        data: [],
        account_positions: [{ code: 'kadus', label: 'Kepala Dusun', scope: 'hamlet_id' }],
      },
    })
    api.getPerangkatDesa.mockResolvedValue({
      data: {
        data: [
          official({
            position: 'kadus',
            position_label: 'Kepala Dusun',
            hamlet_id: 3,
            citizen: { name: 'Dedi' },
          }),
        ],
      },
    })
    wilayahApi.getHamlets.mockResolvedValue({
      data: {
        data: [
          { id: 3, name: 'Patrol' },
          { id: 4, name: 'Cibenda' },
        ],
      },
    })
    const { user, dialog } = await openPromotion()
    const scope = present(dialog)

    await user.selectOptions(within(scope).getByRole('combobox', { name: /Jabatan/ }), 'kadus')

    const held = option(scope, 'Patrol - Dedi')
    expect(held).toBeDisabled()
    expect(held.closest('optgroup')).toHaveProperty(
      'label',
      'Sudah dijabat (ganti lewat tombol Rotasi)',
    )
    expect(option(scope, 'Cibenda')).toBeEnabled()
  })
})

describe('PejabatDesaPage - umpan balik Tetapkan', () => {
  const NIK = '3207010101010001'
  const ELIGIBLE = {
    citizen_id: 'c-1',
    user_id: 'u-1',
    name: 'Siti Aminah',
    username: 'siti',
    eligible: true,
    reason: null,
  }

  beforeEach(() => {
    Object.values(toast).forEach((fn) => fn.mockReset())
    api.promotePerangkatDesa.mockReset()
    api.findOfficialCandidate.mockReset()
    api.findOfficialCandidate.mockResolvedValue({ data: { data: ELIGIBLE } })
    api.getPerangkatDesa.mockResolvedValue({ data: { data: OFFICIALS } })
    api.getOfficialPositionTypes.mockResolvedValue({
      data: { data: POSITION_TYPES, account_positions: ACCOUNT_POSITIONS },
    })
    wilayahApi.getRts.mockResolvedValue({ data: { data: [] } })
    wilayahApi.getRws.mockResolvedValue({ data: { data: [] } })
    wilayahApi.getHamlets.mockResolvedValue({ data: { data: [] } })
  })

  const choosePosition = async () => {
    const opened = await openPromotion()
    const scope = present(opened.dialog)
    await opened.user.selectOptions(
      within(scope).getByRole('combobox', { name: /Jabatan/ }),
      'sekretaris_desa',
    )
    return { ...opened, scope }
  }

  const checkNik = async (user: ReturnType<typeof userEvent.setup>, scope: HTMLElement) => {
    await user.type(within(scope).getByLabelText(/NIK warga/), NIK)
    await user.click(within(scope).getByRole('button', { name: 'Cari' }))
  }

  const attachPhoto = async (user: ReturnType<typeof userEvent.setup>, scope: HTMLElement) => {
    await user.upload(
      within(scope).getByLabelText(/Foto pejabat/),
      new File(['foto'], 'foto.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Pakai foto' }))
  }

  const submit = (user: ReturnType<typeof userEvent.setup>, scope: HTMLElement) =>
    user.click(within(scope).getByRole('button', { name: 'Tetapkan' }))

  it('warns to check the NIK first when Tetapkan is clicked too early', async () => {
    const { user, scope } = await choosePosition()

    expect(within(scope).getByRole('button', { name: 'Tetapkan' })).toBeEnabled()
    await submit(user, scope)

    expect(toast.notifyWarning).toHaveBeenCalledWith(
      'Cek NIK calon pejabat dulu: isi NIK lalu klik Cari.',
    )
    expect(api.promotePerangkatDesa).not.toHaveBeenCalled()
  })

  it('warns with the reason when the candidate cannot be assigned', async () => {
    api.findOfficialCandidate.mockResolvedValue({
      data: {
        data: { ...ELIGIBLE, eligible: false, reason: 'Warga ini sedang menjabat.' },
      },
    })
    const { user, scope } = await choosePosition()
    await checkNik(user, scope)
    await within(scope).findByText(/Warga ini sedang menjabat/)

    await submit(user, scope)

    expect(toast.notifyWarning).toHaveBeenCalledWith(
      'Siti Aminah tidak dapat ditetapkan: Warga ini sedang menjabat.',
    )
    expect(api.promotePerangkatDesa).not.toHaveBeenCalled()
  })

  it('warns to upload a photo once the NIK is checked', async () => {
    const { user, scope } = await choosePosition()
    await checkNik(user, scope)
    await within(scope).findByText(/dapat ditetapkan/)

    await submit(user, scope)

    expect(toast.notifyWarning).toHaveBeenCalledWith('Unggah foto pejabat lebih dulu.')
    expect(api.promotePerangkatDesa).not.toHaveBeenCalled()
  })

  it('shows a success toast after the official is assigned', async () => {
    api.promotePerangkatDesa.mockResolvedValue({
      data: { message: 'Pejabat berhasil ditetapkan.', warnings: [] },
    })
    const { user, scope } = await choosePosition()
    await checkNik(user, scope)
    await within(scope).findByText(/dapat ditetapkan/)
    await attachPhoto(user, scope)

    await submit(user, scope)

    expect(api.promotePerangkatDesa).toHaveBeenCalledTimes(1)
    expect(toast.notifySuccess).toHaveBeenCalledWith('Pejabat berhasil ditetapkan.')
    expect(toast.notifyWarning).not.toHaveBeenCalled()
  })

  it('shows an error toast and keeps the message in the form when assigning fails', async () => {
    api.promotePerangkatDesa.mockRejectedValue({
      response: { status: 422, data: { message: 'Jabatan ini sudah dijabat.' } },
    })
    const { user, scope } = await choosePosition()
    await checkNik(user, scope)
    await within(scope).findByText(/dapat ditetapkan/)
    await attachPhoto(user, scope)

    await submit(user, scope)

    expect(toast.notifyError).toHaveBeenCalledWith('Jabatan ini sudah dijabat.')
    expect(await within(scope).findByRole('alert')).toHaveTextContent('Jabatan ini sudah dijabat.')
    expect(toast.notifySuccess).not.toHaveBeenCalled()
  })
})
