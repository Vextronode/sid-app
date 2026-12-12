import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { invalidatePublicVillageInfo } from '@/features/info-desa/usePublicVillageInfo'
import { queryKeys } from '@/shared/lib/queryKeys'
import type { User } from '@/types'
import {
  LETTER_SIGNAL_DEBOUNCE_MS,
  PUBLIC_ALERT_REFRESH_JITTER_MS,
  PUBLIC_ANNOUNCEMENT_REFRESH_JITTER_MS,
  WEB_PUSH_SIGNAL_DEBOUNCE_MS,
} from '../constants'
import { onRealtimeSignal } from '../realtimeSignals'
import type { RealtimeSignal } from '../realtimeSignals'
import { RealtimeBridge } from './RealtimeBridge'

const auth = vi.hoisted(() => ({
  user: null as Partial<User> | null,
  revalidateUser: vi.fn(),
}))

type Subscription = {
  scopes: string[]
  channel: { type: string; name: string }
  handlers: Record<string, (payload?: unknown) => void>
  unsubscribe: ReturnType<typeof vi.fn>
}

const realtime = vi.hoisted(() => ({
  subscriptions: [] as Subscription[],
  reconnectListeners: [] as Array<() => void>,
}))

vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useAuth: () => ({ user: auth.user, revalidateUser: auth.revalidateUser }),
}))

vi.mock('@/features/info-desa/usePublicVillageInfo', () => ({
  invalidatePublicVillageInfo: vi.fn(),
}))

vi.mock('../realtimeClient', () => ({
  subscribeRealtime: (
    scopes: string[],
    channel: Subscription['channel'],
    handlers: Subscription['handlers'],
  ) => {
    const unsubscribe = vi.fn()
    realtime.subscriptions.push({ scopes, channel, handlers, unsubscribe })
    return unsubscribe
  },
  onRealtimeReconnect: (listener: () => void) => {
    realtime.reconnectListeners.push(listener)
    return () => undefined
  },
}))

const citizen: Partial<User> = {
  id: 'user-1',
  role: 'warga',
  is_active: true,
  must_change_password: false,
}

const official: Partial<User> = { ...citizen, id: 'user-9', role: 'kepala_desa' }

const USER_CHANNEL = 'App.Models.User.user-1'

function renderBridge() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(client, 'invalidateQueries').mockResolvedValue()
  const tree = () => (
    <QueryClientProvider client={client}>
      <RealtimeBridge />
    </QueryClientProvider>
  )
  const view = render(tree())

  return { client, invalidate, rerenderBridge: () => view.rerender(tree()), unmount: view.unmount }
}

// Langganan aktif terakhir untuk channel tertentu.
function subscription(name: string) {
  const found = realtime.subscriptions.filter((item) => item.channel.name === name).at(-1)
  if (!found) throw new Error(`Channel ${name} tidak di-subscribe.`)
  return found
}

function isSubscribed(name: string) {
  return realtime.subscriptions.some(
    (item) => item.channel.name === name && item.unsubscribe.mock.calls.length === 0,
  )
}

describe('RealtimeBridge', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    auth.user = null
    auth.revalidateUser = vi.fn()
    realtime.subscriptions = []
    realtime.reconnectListeners = []
    vi.mocked(invalidatePublicVillageInfo).mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('always listens to public disaster alerts and announcements, also without login', () => {
    renderBridge()

    expect(subscription('disaster-alerts')).toMatchObject({
      scopes: ['disaster-alerts'],
      channel: { type: 'public', name: 'disaster-alerts' },
    })
    expect(subscription('announcements')).toMatchObject({
      scopes: ['announcements'],
      channel: { type: 'public', name: 'announcements' },
    })
    expect(realtime.subscriptions).toHaveLength(2)
  })

  it('signals the Pengumuman menu at once and refreshes the public bar after a random delay', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    renderBridge()
    const announcements = vi.fn()
    const stop = onRealtimeSignal('announcements', announcements)

    subscription('announcements').handlers['.announcement.changed']({ id: '1' })

    expect(announcements).toHaveBeenCalledTimes(1)
    expect(invalidatePublicVillageInfo).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(PUBLIC_ANNOUNCEMENT_REFRESH_JITTER_MS * 0.5)
    })
    expect(invalidatePublicVillageInfo).toHaveBeenCalledTimes(1)
    stop()
  })

  it('cancels a pending announcement refresh when unmounted', () => {
    const { unmount } = renderBridge()

    subscription('announcements').handlers['.announcement.changed']({ id: '1' })
    unmount()

    act(() => {
      vi.advanceTimersByTime(PUBLIC_ANNOUNCEMENT_REFRESH_JITTER_MS)
    })
    expect(invalidatePublicVillageInfo).not.toHaveBeenCalled()
  })

  it('refreshes the public announcement after reconnecting', () => {
    renderBridge()

    realtime.reconnectListeners.forEach((listener) => listener())

    expect(invalidatePublicVillageInfo).toHaveBeenCalledTimes(1)
  })

  it('refreshes the staff lists at once and the public bar after a random delay', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const { invalidate } = renderBridge()

    subscription('disaster-alerts').handlers['.disaster-alerts.changed']({ id: 'a-1' })

    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.disasterAlerts.staffAll })
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: queryKeys.disasterAlerts.public })

    act(() => {
      vi.advanceTimersByTime(PUBLIC_ALERT_REFRESH_JITTER_MS * 0.5)
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.disasterAlerts.public })
  })

  it('subscribes a citizen to their own channel for notifications and letters', () => {
    auth.user = citizen

    renderBridge()

    expect(subscription(USER_CHANNEL)).toMatchObject({
      scopes: ['notifications', 'letters'],
      channel: { type: 'private', name: USER_CHANNEL },
    })
    expect(isSubscribed('letters.staff')).toBe(false)
  })

  it('subscribes officials to the staff letters channel as well', () => {
    auth.user = official

    renderBridge()

    expect(subscription('App.Models.User.user-9').scopes).toEqual(['notifications'])
    expect(subscription('letters.staff')).toMatchObject({
      scopes: ['letters'],
      channel: { type: 'private', name: 'letters.staff' },
    })
  })

  it('refreshes notifications when a new one is announced', () => {
    auth.user = citizen
    const { invalidate } = renderBridge()

    subscription(USER_CHANNEL).handlers['.notification.created']({ type: 'notification' })

    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.notifications.all })
  })

  it('merges letter signals that arrive together into one refresh', () => {
    auth.user = official
    const { invalidate } = renderBridge()
    const onStaffLetter = subscription('letters.staff').handlers['.letter.changed']
    const onOwnLetter = subscription('App.Models.User.user-9').handlers['.letter.changed']

    onStaffLetter({ id: 'l-1' })
    onOwnLetter({ id: 'l-1' })
    onStaffLetter({ id: 'l-2' })
    expect(invalidate).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(LETTER_SIGNAL_DEBOUNCE_MS)
    })

    expect(invalidate).toHaveBeenCalledTimes(2)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.surat.all })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.dashboard.letterStats })
  })

  it.each([
    ['inactive account', { ...citizen, is_active: false }],
    ['account that must change its password', { ...citizen, must_change_password: true }],
  ])('only listens to public channels for an %s', (_label, user) => {
    auth.user = user

    renderBridge()

    expect(realtime.subscriptions.map((item) => item.channel.name)).toEqual([
      'disaster-alerts',
      'announcements',
    ])
  })

  it('leaves private channels on logout but keeps public alerts', () => {
    auth.user = official
    const { rerenderBridge } = renderBridge()

    auth.user = null
    rerenderBridge()

    expect(isSubscribed('App.Models.User.user-9')).toBe(false)
    expect(isSubscribed('letters.staff')).toBe(false)
    expect(isSubscribed('disaster-alerts')).toBe(true)
    expect(isSubscribed('announcements')).toBe(true)
  })

  it('switches channels when another account signs in', () => {
    auth.user = official
    const { rerenderBridge } = renderBridge()

    auth.user = citizen
    rerenderBridge()

    expect(isSubscribed('App.Models.User.user-9')).toBe(false)
    expect(isSubscribed('letters.staff')).toBe(false)
    expect(subscription(USER_CHANNEL).scopes).toEqual(['notifications', 'letters'])
  })

  it('cancels pending refreshes when unmounted', () => {
    auth.user = citizen
    const { invalidate, unmount } = renderBridge()

    subscription(USER_CHANNEL).handlers['.letter.changed']({ id: 'l-1' })
    subscription('disaster-alerts').handlers['.disaster-alerts.changed']({ id: 'a-1' })
    invalidate.mockClear()
    unmount()

    act(() => {
      vi.advanceTimersByTime(PUBLIC_ALERT_REFRESH_JITTER_MS)
    })
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('refetches only realtime queries after reconnecting', () => {
    const { client, invalidate } = renderBridge()
    const cache = client.getQueryCache()
    cache.build(client, { queryKey: ['notifications', 'list'], meta: { realtime: true } })
    cache.build(client, { queryKey: ['cms', 'news'] })
    const live = cache.find({ queryKey: ['notifications', 'list'] })
    const other = cache.find({ queryKey: ['cms', 'news'] })

    realtime.reconnectListeners.forEach((listener) => listener())

    const predicate = invalidate.mock.calls[0]?.[0]?.predicate
    expect(live && predicate?.(live)).toBe(true)
    expect(other && predicate?.(other)).toBe(false)
  })
  // Sinyal lokal yang diterima halaman (realtimeSignals) selama satu test.
  function listen(signal: RealtimeSignal) {
    const listener = vi.fn()
    const stop = onRealtimeSignal(signal, listener)
    return { listener, stop }
  }

  it.each([
    ['staf_sid', true, true],
    ['kasi_pemerintahan', true, false],
    ['rt', false, true],
    ['rw', false, true],
    ['kadus', false, true],
    ['kepala_desa', false, false],
    ['kaur_tu_umum', false, false],
  ])('subscribes %s to the request queues it reviews', (role, submissions, areaRequests) => {
    auth.user = { ...official, role: role as User['role'] }

    renderBridge()

    expect(isSubscribed('citizen-data-submissions.staff')).toBe(submissions)
    expect(isSubscribed('area-requests.staff')).toBe(areaRequests)
  })

  it.each([
    ['staf_sid', true],
    ['kasi_pemerintahan', false],
    ['kaur_tu_umum', false],
    ['kepala_desa', false],
    ['rt', false],
    ['warga', false],
  ])('subscribes %s to the notification subscribers channel: %s', (role, expected) => {
    auth.user = { ...official, role: role as User['role'] }

    renderBridge()

    expect(isSubscribed('web-push-subscribers.staff')).toBe(expected)
  })

  it('refreshes the notification subscribers list once for a burst of signals', () => {
    auth.user = { ...official, role: 'staf_sid' }
    const { invalidate } = renderBridge()
    const channel = subscription('web-push-subscribers.staff')
    const onChange = channel.handlers['.web-push-subscriber.changed']

    expect(channel.scopes).toEqual(['web-push-subscribers'])

    onChange({ id: 'u-1' })
    act(() => {
      vi.advanceTimersByTime(WEB_PUSH_SIGNAL_DEBOUNCE_MS - 1)
    })
    onChange({ id: 'u-2' })
    expect(invalidate).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(WEB_PUSH_SIGNAL_DEBOUNCE_MS)
    })

    expect(invalidate).toHaveBeenCalledTimes(1)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.webPushSubscribers.all })
  })

  it('never subscribes citizens to the request queues', () => {
    auth.user = citizen

    renderBridge()

    expect(isSubscribed('citizen-data-submissions.staff')).toBe(false)
    expect(isSubscribed('area-requests.staff')).toBe(false)
  })

  it('forwards request queue events to the pages as local signals', () => {
    auth.user = { ...official, role: 'staf_sid' }
    renderBridge()
    const submissions = listen('citizen-data-submissions')
    const registrations = listen('account-registrations')
    const photos = listen('profile-photo-requests')

    subscription('citizen-data-submissions.staff').handlers['.citizen-data-submission.changed']({
      id: '1',
    })
    subscription('area-requests.staff').handlers['.account-registration.changed']({ id: '2' })
    subscription('area-requests.staff').handlers['.profile-photo-request.changed']({ id: '3' })

    expect(subscription('citizen-data-submissions.staff').scopes).toEqual([
      'citizen-data-submissions',
    ])
    expect(subscription('area-requests.staff').scopes).toEqual(['account-requests'])
    expect(submissions.listener).toHaveBeenCalledTimes(1)
    expect(registrations.listener).toHaveBeenCalledTimes(1)
    expect(photos.listener).toHaveBeenCalledTimes(1)
    ;[submissions, registrations, photos].forEach(({ stop }) => stop())
  })

  it('rechecks the session of a citizen whose own request was decided', () => {
    auth.user = citizen
    renderBridge()
    const photos = listen('profile-photo-requests')

    subscription(USER_CHANNEL).handlers['.account-registration.changed']({ id: '2' })
    subscription(USER_CHANNEL).handlers['.profile-photo-request.changed']({ id: '3' })

    expect(auth.revalidateUser).toHaveBeenCalledTimes(2)
    expect(photos.listener).toHaveBeenCalledTimes(1)
    photos.stop()
  })

  it.each([
    ['citizen', citizen, USER_CHANNEL],
    ['official', official, 'App.Models.User.user-9'],
  ])('rechecks the session of a(n) %s whose account access changed', (_label, user, channel) => {
    auth.user = user
    renderBridge()

    subscription(channel).handlers['.account.changed']({ id: user.id })

    expect(auth.revalidateUser).toHaveBeenCalledTimes(1)
  })

  it('resends every request signal after reconnecting', () => {
    renderBridge()
    const submissions = listen('citizen-data-submissions')
    const registrations = listen('account-registrations')

    realtime.reconnectListeners.forEach((listener) => listener())

    expect(submissions.listener).toHaveBeenCalledTimes(1)
    expect(registrations.listener).toHaveBeenCalledTimes(1)
    ;[submissions, registrations].forEach(({ stop }) => stop())
  })
})
