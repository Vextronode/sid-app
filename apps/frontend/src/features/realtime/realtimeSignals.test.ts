import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SIGNAL_DEBOUNCE_MS, emitRealtimeSignal, useRealtimeSignal } from './realtimeSignals'

describe('useRealtimeSignal', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('merges signals that arrive close together into one reload', () => {
    const reload = vi.fn()
    renderHook(() => useRealtimeSignal('account-registrations', reload))

    emitRealtimeSignal('account-registrations')
    emitRealtimeSignal('account-registrations')
    expect(reload).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(SIGNAL_DEBOUNCE_MS)
    })
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('ignores other signals and stops listening when disabled or unmounted', () => {
    const reload = vi.fn()
    const { rerender, unmount } = renderHook(
      ({ enabled }) => useRealtimeSignal('profile-photo-requests', reload, enabled),
      { initialProps: { enabled: true } },
    )

    emitRealtimeSignal('citizen-data-submissions')
    rerender({ enabled: false })
    emitRealtimeSignal('profile-photo-requests')
    rerender({ enabled: true })
    unmount()
    emitRealtimeSignal('profile-photo-requests')

    act(() => {
      vi.advanceTimersByTime(SIGNAL_DEBOUNCE_MS)
    })
    expect(reload).not.toHaveBeenCalled()
  })

  it('calls the latest callback', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = renderHook(
      ({ callback }) => useRealtimeSignal('citizen-data-submissions', callback),
      { initialProps: { callback: first } },
    )

    rerender({ callback: second })
    emitRealtimeSignal('citizen-data-submissions')
    act(() => {
      vi.advanceTimersByTime(SIGNAL_DEBOUNCE_MS)
    })

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })
})
