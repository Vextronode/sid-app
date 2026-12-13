import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_NAME } from '@/lib/constants/app'
import { ErrorBoundary } from './ErrorBoundary'

function Boom({ error }: { error: Error }): never {
  throw error
}

const chunkError = () =>
  new TypeError('Failed to fetch dynamically imported module: /assets/KelolaBeritaPage-3f2a.js')

describe('ErrorBoundary', () => {
  const reload = vi.fn()
  let online = true

  beforeEach(() => {
    online = true
    vi.stubGlobal('location', { ...window.location, reload })
    vi.spyOn(window.navigator, 'onLine', 'get').mockImplementation(() => online)
    // React mencatat galat yang ditangkap boundary ke console.error.
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    reload.mockReset()
    window.sessionStorage.clear()
  })

  it('replaces a crashed page with the error page instead of a blank screen', async () => {
    render(
      <ErrorBoundary homeHref="/admin/rt" homeLabel="Ke Ringkasan">
        <Boom error={new TypeError("Cannot read properties of undefined (reading 'nik')")} />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('heading', { name: 'Terjadi kesalahan' })).toBeInTheDocument()
    // Crash di aplikasi bukan respons HTTP: tanpa kode galat.
    expect(screen.queryByText(/Kode galat/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ke Ringkasan' })).toHaveAttribute('href', '/admin/rt')

    await userEvent.click(screen.getByRole('button', { name: 'Muat ulang halaman' }))

    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('forgets the error once the visitor navigates to another page', () => {
    const { rerender } = render(
      <ErrorBoundary resetKey="/admin/data-warga">
        <Boom error={new Error('gagal')} />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('heading', { name: 'Terjadi kesalahan' })).toBeInTheDocument()

    rerender(
      <ErrorBoundary resetKey="/admin/kelola-berita">
        <p>Kelola Berita</p>
      </ErrorBoundary>,
    )

    expect(screen.getByText('Kelola Berita')).toBeInTheDocument()
  })

  it('reloads once by itself when a page fails to load right after a release', async () => {
    render(
      <ErrorBoundary>
        <Boom error={chunkError()} />
      </ErrorBoundary>,
    )

    expect(screen.getByText('Memuat versi terbaru...')).toBeInTheDocument()
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(window.sessionStorage.getItem('sid-chunk-reload-at')).not.toBeNull()
  })

  it('asks the visitor to reload when the automatic reload just happened', async () => {
    window.sessionStorage.setItem('sid-chunk-reload-at', String(Date.now()))

    render(
      <ErrorBoundary>
        <Boom error={chunkError()} />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('heading', { name: 'Aplikasi perlu dimuat ulang' })).toBeInTheDocument()
    expect(reload).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Muat ulang' }))

    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('shows the offline page when a page failed to load without a connection, then reloads once online', () => {
    online = false

    render(
      <ErrorBoundary>
        <Boom error={chunkError()} />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('heading', { name: 'Tidak ada koneksi internet' })).toBeInTheDocument()
    expect(reload).not.toHaveBeenCalled()

    act(() => {
      online = true
      window.dispatchEvent(new Event('online'))
    })

    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('frames the error with the app logo when there is no layout', () => {
    render(
      <ErrorBoundary standalone>
        <Boom error={new Error('gagal')} />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('link', { name: APP_NAME })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Ke Beranda' })).toHaveAttribute('href', '/')
  })
})
