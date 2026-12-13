import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ConnectionBanner, RESTORED_VISIBLE_MS } from './ConnectionBanner'

describe('ConnectionBanner', () => {
  let online = true

  const goOffline = () =>
    act(() => {
      online = false
      window.dispatchEvent(new Event('offline'))
    })

  const goOnline = () =>
    act(() => {
      online = true
      window.dispatchEvent(new Event('online'))
    })

  beforeEach(() => {
    online = true
    vi.spyOn(window.navigator, 'onLine', 'get').mockImplementation(() => online)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.documentElement.style.removeProperty('--sid-connection-offset')
  })

  it('keeps an empty live region while online', () => {
    render(<ConnectionBanner />)

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('shows a banner while offline and a short confirmation once the connection is back', () => {
    vi.useFakeTimers()
    render(<ConnectionBanner />)

    goOffline()

    expect(screen.getByRole('status')).toHaveTextContent(
      'Tidak ada koneksi internet. Data di layar mungkin belum terbaru.',
    )

    goOnline()

    expect(screen.getByRole('status')).toHaveTextContent('Koneksi internet tersambung kembali.')

    act(() => {
      vi.advanceTimersByTime(RESTORED_VISIBLE_MS)
    })

    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('shows the banner right away when the page opens offline', () => {
    online = false

    render(<ConnectionBanner />)

    expect(screen.getByRole('status')).toHaveTextContent('Tidak ada koneksi internet.')
  })

  // ResizeObserver tiruan: melaporkan tinggi banner sekali saat diamati.
  const observeBannerHeight = (height: number) => {
    class FakeResizeObserver {
      callback: ResizeObserverCallback

      constructor(callback: ResizeObserverCallback) {
        this.callback = callback
      }

      observe(target: Element) {
        Object.defineProperty(target, 'offsetHeight', { configurable: true, value: height })
        this.callback(
          [{ target } as unknown as ResizeObserverEntry],
          this as unknown as ResizeObserver,
        )
      }

      unobserve() {}

      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  }

  const offset = () => document.documentElement.style.getPropertyValue('--sid-connection-offset')

  it('does not lift the toasts while the banner is hidden behind a full offline page', () => {
    // Banner disembunyikan CSS (display: none), jadi tingginya 0.
    observeBannerHeight(0)

    render(<ConnectionBanner />)
    goOffline()

    expect(offset()).toBe('')
  })

  it('lifts the toasts above the banner while it is shown', () => {
    observeBannerHeight(52)
    vi.useFakeTimers()

    render(<ConnectionBanner />)
    expect(offset()).toBe('')

    goOffline()
    // Tinggi banner 52px + jarak 8px.
    expect(offset()).toBe('60px')

    goOnline()
    act(() => {
      vi.advanceTimersByTime(RESTORED_VISIBLE_MS)
    })

    expect(offset()).toBe('')
  })
})
