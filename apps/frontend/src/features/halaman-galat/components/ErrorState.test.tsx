import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import { ErrorState, GalatAction } from './ErrorState'

describe('ErrorState', () => {
  it('shows the title, explanation and reference code of the kind', () => {
    render(<ErrorState kind="not-found" />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'Halaman tidak ditemukan' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Mungkin ada salah ketik/)).toBeInTheDocument()
    expect(screen.getByText('Kode galat 404')).toBeInTheDocument()
  })

  it('names the section after its heading for screen readers', () => {
    render(<ErrorState kind="forbidden" />)

    expect(
      screen.getByRole('region', { name: 'Anda tidak punya akses ke halaman ini' }),
    ).toBeInTheDocument()
  })

  it('lets the caller replace the copy and hide the code', () => {
    render(
      <ErrorState
        kind="not-found"
        title="Berita tidak ditemukan"
        description="Berita ini sudah dihapus."
        code={null}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Berita tidak ditemukan' })).toBeInTheDocument()
    expect(screen.getByText('Berita ini sudah dihapus.')).toBeInTheDocument()
    expect(screen.queryByText(/Kode galat/)).not.toBeInTheDocument()
  })

  it('shows the actual status code when one is given', () => {
    render(<ErrorState kind="unavailable" code={502} />)

    expect(screen.getByText('Kode galat 502')).toBeInTheDocument()
  })

  it('has no code for states that are not HTTP responses', () => {
    render(<ErrorState kind="offline" />)

    expect(screen.getByRole('heading', { name: 'Tidak ada koneksi internet' })).toBeInTheDocument()
    expect(screen.queryByText(/Kode galat/)).not.toBeInTheDocument()
  })

  it('puts the panel variant inside the dashboard content spacing', () => {
    const { container } = render(<ErrorState kind="forbidden" variant="panel" />)

    expect(container.querySelector('.sid-galat-area > .sid-galat--panel')).not.toBeNull()
  })

  it('renders actions as in-app links, plain links or buttons', async () => {
    const onClick = vi.fn()

    render(
      <MemoryRouter>
        <ErrorState
          kind="server-error"
          actions={
            <>
              <GalatAction to="/">Ke Beranda</GalatAction>
              <GalatAction onClick={onClick}>Muat ulang halaman</GalatAction>
              <GalatAction href="/admin/rt" tone="secondary">
                Ke Ringkasan
              </GalatAction>
            </>
          }
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Ke Beranda' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Ke Ringkasan' })).toHaveAttribute('href', '/admin/rt')

    await userEvent.click(screen.getByRole('button', { name: 'Muat ulang halaman' }))

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('asks search engines not to index a not-found page, and only that page', () => {
    const robots = () => document.head.querySelector('meta[name="robots"]')
    const { rerender, unmount } = render(<ErrorState kind="not-found" />)

    // Nginx menjawab alamat tak dikenal dengan 200 (soft 404).
    expect(robots()).toHaveAttribute('content', 'noindex')

    rerender(<ErrorState kind="server-error" />)
    expect(robots()).toBeNull()

    rerender(<ErrorState kind="not-found" />)
    unmount()
    expect(robots()).toBeNull()
  })
})
