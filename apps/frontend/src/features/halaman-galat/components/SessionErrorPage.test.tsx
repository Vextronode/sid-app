import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SessionErrorPage } from './SessionErrorPage'

describe('SessionErrorPage', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('explains a server outage, shows its status and retries by itself after the countdown', () => {
    vi.useFakeTimers()
    // Percobaan yang belum selesai: halaman menampilkan status menghubungkan.
    const onRetry = vi.fn(() => new Promise<never>(() => {}))

    render(<SessionErrorPage error={{ kind: 'unavailable', status: 503 }} onRetry={onRetry} />)

    expect(
      screen.getByRole('heading', { name: 'Layanan sedang tidak tersedia' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Kode galat 503')).toBeInTheDocument()
    expect(screen.getByText('Mencoba lagi dalam 30 detik')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(29_000)
    })

    expect(screen.getByText('Mencoba lagi dalam 1 detik')).toBeInTheDocument()
    expect(onRetry).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(1_000)
    })

    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Menghubungkan ke server…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Coba lagi sekarang' })).toBeDisabled()
  })

  it('waits as long as Retry-After asks (maintenance mode)', () => {
    render(
      <SessionErrorPage
        error={{ kind: 'unavailable', status: 503, retryAfter: 120 }}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByText('Mencoba lagi dalam 120 detik')).toBeInTheDocument()
  })

  it('retries immediately from the button', async () => {
    const onRetry = vi.fn().mockResolvedValue(null)

    render(<SessionErrorPage error={{ kind: 'unavailable', status: 502 }} onRetry={onRetry} />)

    await userEvent.click(screen.getByRole('button', { name: 'Coba lagi sekarang' }))

    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('waits for the connection to come back instead of counting down when offline', async () => {
    vi.useFakeTimers()
    const onRetry = vi.fn().mockResolvedValue(null)

    render(<SessionErrorPage error={{ kind: 'offline' }} onRetry={onRetry} />)

    expect(screen.getByRole('heading', { name: 'Tidak ada koneksi internet' })).toBeInTheDocument()
    expect(screen.queryByText(/Kode galat/)).not.toBeInTheDocument()
    expect(screen.getByText('Menunggu koneksi kembali…')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(onRetry).not.toHaveBeenCalled()

    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })

    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('drops the reload advice for a server error, since the page retries by itself', () => {
    render(<SessionErrorPage error={{ kind: 'server-error', status: 500 }} onRetry={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Terjadi kesalahan' })).toBeInTheDocument()
    expect(screen.getByText(/mencoba lagi secara otomatis/)).toBeInTheDocument()
    expect(screen.queryByText(/Muat ulang halaman/)).not.toBeInTheDocument()
    expect(screen.getByText('Kode galat 500')).toBeInTheDocument()
  })
})
