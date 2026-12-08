import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  createOfficialPositionType: vi.fn(),
  deleteOfficialPositionType: vi.fn(),
  updateOfficialPositionType: vi.fn(),
}))

vi.mock('../api', () => api)

import OfficialPositionTypeManager from './OfficialPositionTypeManager'

describe('OfficialPositionTypeManager', () => {
  it('shows a duplicate name rejection as an error card', async () => {
    const user = userEvent.setup()
    api.createOfficialPositionType.mockRejectedValue({
      response: {
        data: { errors: { label: ['Nama jabatan ini sudah dipakai. Gunakan nama lain.'] } },
      },
    })
    render(<OfficialPositionTypeManager types={[]} onChanged={vi.fn()} onClose={vi.fn()} />)

    await user.type(screen.getByRole('textbox', { name: /Nama jabatan/ }), 'Ketua RT')
    await user.click(screen.getByRole('button', { name: 'Tambah Jabatan' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Nama jabatan ini sudah dipakai. Gunakan nama lain.')
    expect(alert).toHaveClass('sid-admin-alert', 'sid-admin-alert-error')
    // Galat simpan tampil di form, dekat tombolnya.
    expect(alert.closest('form')).not.toBeNull()
  })

  it('brings the edit form into view and focuses it when Ubah is clicked', async () => {
    const user = userEvent.setup()
    const scrollIntoView = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoView
    render(
      <OfficialPositionTypeManager
        types={[
          {
            id: 7,
            code: 'kasi_ketentraman',
            label: 'Kasi Ketentraman',
            is_single_occupant: true,
            sort_order: 70,
            is_active: true,
          },
        ]}
        onChanged={vi.fn()}
        onClose={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Ubah Kasi Ketentraman' }))

    const name = screen.getByRole('textbox', { name: /Nama jabatan/ })
    expect(screen.getByRole('heading', { name: 'Ubah Jenis Jabatan' })).toBeInTheDocument()
    expect(name).toHaveValue('Kasi Ketentraman')
    expect(name).toHaveFocus()
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }))
    expect(scrollIntoView.mock.contexts[0]).toBe(name.closest('form'))
    expect(screen.getByRole('cell', { name: 'Kasi Ketentraman' }).closest('tr')).toHaveClass(
      'is-editing',
    )
  })
})
