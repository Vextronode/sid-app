import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ user: null as { role: string } | null }))

vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useAuth: () => ({ user: auth.user }),
}))

import { NotFoundPage } from './NotFoundPage'

describe('NotFoundPage', () => {
  afterEach(() => {
    auth.user = null
    window.history.replaceState(null, '')
  })

  it('offers the way back to the village home page on the public site', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ke Beranda' })).toHaveAttribute('href', '/')
    expect(screen.getByText('Kode galat 404')).toBeInTheDocument()
    // Dibuka langsung dari tautan luar: tidak ada halaman sebelumnya di situs.
    expect(screen.queryByRole('button', { name: /Kembali/ })).not.toBeInTheDocument()
  })

  it('sends officials to their own Ringkasan inside the dashboard', () => {
    auth.user = { role: 'rt' }

    const { container } = render(
      <MemoryRouter>
        <NotFoundPage variant="panel" />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Ke Ringkasan' })).toHaveAttribute('href', '/admin/rt')
    expect(container.querySelector('.sid-galat--panel')).not.toBeNull()
  })

  it('offers to go back when the visitor came from another page of the site', async () => {
    // BrowserRouter menyimpan urutan riwayat di history.state.idx.
    window.history.replaceState({ idx: 1 }, '')

    render(
      <MemoryRouter initialEntries={['/berita', '/berita-lama']} initialIndex={1}>
        <Routes>
          <Route path="/berita" element={<p>Daftar berita</p>} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Kembali ke halaman sebelumnya' }))

    expect(screen.getByText('Daftar berita')).toBeInTheDocument()
  })
})
