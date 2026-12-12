import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { REALTIME_SAFETY_INTERVAL } from '@/features/realtime/constants'

const http = vi.hoisted(() => ({ get: vi.fn() }))
const realtime = vi.hoisted(() => ({ live: false }))

vi.mock('@/lib/api', () => ({ default: http }))
vi.mock('@/features/realtime/realtimeClient', () => ({
  isRealtimeLive: () => realtime.live,
}))

// State modul (permintaan bersama, pendengar) dimulai bersih di tiap test.
async function loadModule() {
  vi.resetModules()
  return import('./usePublicVillageInfo')
}

const homeCalls = () => http.get.mock.calls.filter(([url]) => url === '/api/public/home').length

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
  document.dispatchEvent(new Event('visibilitychange'))
}

async function flush() {
  await act(async () => {
    await Promise.resolve()
  })
}

describe('usePublicVillageInfo', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    window.localStorage.clear()
    realtime.live = false
    http.get.mockReset()
    http.get.mockImplementation((url: string) =>
      Promise.resolve({
        data: {
          data:
            url === '/api/public/home'
              ? { village: { id: 1, name: 'Desa Cibenda' }, announcement: null }
              : [],
        },
      }),
    )
    setVisibility('visible')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does not request anything when no public component is mounted', async () => {
    const { invalidatePublicVillageInfo } = await loadModule()

    invalidatePublicVillageInfo()

    expect(http.get).not.toHaveBeenCalled()
  })

  it('reloads at once for a mounted component when invalidated', async () => {
    const { invalidatePublicVillageInfo, usePublicVillageInfo } = await loadModule()
    renderHook(() => usePublicVillageInfo())
    await flush()
    expect(homeCalls()).toBe(1)

    invalidatePublicVillageInfo()
    await flush()

    expect(homeCalls()).toBe(2)
  })

  it('reloads the announcement on a newly mounted component after a change', async () => {
    const { invalidatePublicVillageInfo, usePublicVillageInfo } = await loadModule()
    const first = renderHook(() => usePublicVillageInfo())
    await flush()
    first.unmount()

    invalidatePublicVillageInfo()
    expect(homeCalls()).toBe(1)

    renderHook(() => usePublicVillageInfo())
    await flush()
    expect(homeCalls()).toBe(2)
  })

  it('polls while realtime is down', async () => {
    const { PUBLIC_INFO_POLL_MS, usePublicVillageInfo } = await loadModule()
    renderHook(() => usePublicVillageInfo())
    await flush()

    act(() => {
      vi.advanceTimersByTime(PUBLIC_INFO_POLL_MS)
    })
    await flush()

    expect(homeCalls()).toBe(2)
  })

  it('only polls as a rare safety net while realtime is live', async () => {
    realtime.live = true
    const { PUBLIC_INFO_POLL_MS, usePublicVillageInfo } = await loadModule()
    renderHook(() => usePublicVillageInfo())
    await flush()

    act(() => {
      vi.advanceTimersByTime(PUBLIC_INFO_POLL_MS)
    })
    expect(homeCalls()).toBe(1)

    act(() => {
      vi.advanceTimersByTime(REALTIME_SAFETY_INTERVAL + PUBLIC_INFO_POLL_MS)
    })
    await flush()
    expect(homeCalls()).toBe(2)
  })

  it('does not poll while the tab is hidden', async () => {
    const { PUBLIC_INFO_POLL_MS, usePublicVillageInfo } = await loadModule()
    renderHook(() => usePublicVillageInfo())
    await flush()
    setVisibility('hidden')

    act(() => {
      vi.advanceTimersByTime(PUBLIC_INFO_POLL_MS * 2)
    })

    expect(homeCalls()).toBe(1)
  })

  it('reloads when the tab becomes visible again after a while', async () => {
    const { PUBLIC_INFO_FOCUS_MIN_AGE_MS, usePublicVillageInfo } = await loadModule()
    renderHook(() => usePublicVillageInfo())
    await flush()

    setVisibility('hidden')
    setVisibility('visible')
    expect(homeCalls()).toBe(1)

    setVisibility('hidden')
    act(() => {
      vi.advanceTimersByTime(PUBLIC_INFO_FOCUS_MIN_AGE_MS)
    })
    setVisibility('visible')
    await flush()
    expect(homeCalls()).toBe(2)
  })

  it('stops refreshing once the last component unmounts', async () => {
    const { PUBLIC_INFO_POLL_MS, usePublicVillageInfo } = await loadModule()
    const view = renderHook(() => usePublicVillageInfo())
    await flush()
    view.unmount()

    act(() => {
      vi.advanceTimersByTime(PUBLIC_INFO_POLL_MS * 3)
    })
    setVisibility('visible')

    expect(homeCalls()).toBe(1)
  })
})
