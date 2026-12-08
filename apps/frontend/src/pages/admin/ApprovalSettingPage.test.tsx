import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1', role: 'staf_sid' } }),
}))
vi.mock('@/components/layout/SiteFooter', () => ({ SiteFooter: (): null => null }))

const api = vi.hoisted(() => ({
  getApprovalSettings: vi.fn(),
  updateApprovalSetting: vi.fn(),
}))
vi.mock('@/features/approval/api', () => api)

import ApprovalSettingPage from './ApprovalSettingPage'

const settings = [
  { id: 1, approval_level: 'rt', deadline_hours: 24, reminder_hours: 6, is_active: true },
  { id: 2, approval_level: 'kepala_desa', deadline_hours: 48, reminder_hours: 12, is_active: true },
]

function renderPage() {
  api.getApprovalSettings.mockResolvedValue({ data: { data: settings } })

  return render(<ApprovalSettingPage />)
}

// Baris tahap = kontainer terdekat yang memuat tombol Simpan tahap itu.
const rowOf = (stage: string) =>
  screen.getByText(stage, { selector: 'p' }).parentElement!.parentElement!

describe('ApprovalSettingPage', () => {
  // Regresi: halaman dulu dibungkus sid-desktop-page yang disembunyikan di
  // layar ponsel, sehingga halaman tampak kosong.
  it('renders one layout for every screen size', async () => {
    const { container } = renderPage()

    expect(await screen.findByText('Kepala Desa')).toBeInTheDocument()
    expect(container.querySelector('.sid-desktop-page')).toBeNull()
    expect(within(rowOf('RT')).getByRole('spinbutton', { name: /^Batas waktu/ })).toHaveValue(24)
    expect(within(rowOf('RT')).getByRole('spinbutton', { name: /^Pengingat/ })).toHaveValue(6)
  })

  it('shows a validation message in the row that was saved', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Kepala Desa')

    const row = rowOf('Kepala Desa')
    const reminder = within(row).getByRole('spinbutton', { name: /^Pengingat/ })
    await user.clear(reminder)
    await user.type(reminder, '48')
    await user.click(within(row).getByRole('button', { name: 'Simpan' }))

    expect(within(row).getByRole('alert')).toHaveTextContent(
      'Pengingat harus lebih kecil dari batas waktu.',
    )
    expect(within(rowOf('RT')).queryByRole('alert')).toBeNull()
    expect(api.updateApprovalSetting).not.toHaveBeenCalled()
  })
})
