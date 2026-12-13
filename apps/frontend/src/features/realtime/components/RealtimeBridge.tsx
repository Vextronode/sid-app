import { useEffect, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { QueryClient, QueryKey } from '@tanstack/react-query'

import { useAuth } from '@/features/auth/contexts/AuthContext'
import { invalidatePublicVillageInfo } from '@/features/info-desa/usePublicVillageInfo'
import { queryKeys } from '@/shared/lib/queryKeys'
import {
  LETTER_SIGNAL_DEBOUNCE_MS,
  PUBLIC_ALERT_REFRESH_JITTER_MS,
  PUBLIC_ANNOUNCEMENT_REFRESH_JITTER_MS,
  REALTIME_EVENTS,
  WEB_PUSH_SIGNAL_DEBOUNCE_MS,
  realtimeChannels,
} from '../constants'
import { onRealtimeReconnect, subscribeRealtime } from '../realtimeClient'
import { ALL_REALTIME_SIGNALS, emitRealtimeSignal } from '../realtimeSignals'

// Pemeriksa pengajuan data penduduk dan pemegang permintaan akun warga,
// sama dengan otorisasi channel di backend (routes/channels.php).
const SUBMISSION_REVIEWER_ROLES = new Set(['staf_sid', 'kasi_pemerintahan'])
const AREA_REQUEST_ROLES = new Set(['rt', 'rw', 'kadus', 'staf_sid'])
// Pembaca menu Pelanggan Notifikasi.
const WEB_PUSH_MONITOR_ROLES = new Set(['staf_sid'])

const emitAccountRegistrations = () => emitRealtimeSignal('account-registrations')
const emitProfilePhotoRequests = () => emitRealtimeSignal('profile-photo-requests')

// Invalidasi `keys` sekali untuk sinyal yang berdekatan (dalam `delayMs`).
function createDebouncedRefresh(
  queryClient: QueryClient,
  keys: readonly QueryKey[],
  delayMs: number,
) {
  let timer: ReturnType<typeof setTimeout> | null = null

  const run = () => {
    if (timer) clearTimeout(timer)

    timer = setTimeout(() => {
      timer = null
      keys.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }))
    }, delayMs)
  }

  const cancel = () => {
    if (timer) clearTimeout(timer)
    timer = null
  }

  return { run, cancel }
}

// Daftar surat, ringkasan, detail (semua di bawah ['surat']) dan grafik
// pengajuan per hari.
const createLetterRefresh = (queryClient: QueryClient) =>
  createDebouncedRefresh(
    queryClient,
    [queryKeys.surat.all, queryKeys.dashboard.letterStats],
    LETTER_SIGNAL_DEBOUNCE_MS,
  )

// Daftar dan ringkasan menu Pelanggan Notifikasi.
const createSubscriberRefresh = (queryClient: QueryClient) =>
  createDebouncedRefresh(
    queryClient,
    [queryKeys.webPushSubscribers.all],
    WEB_PUSH_SIGNAL_DEBOUNCE_MS,
  )

/**
 * Listener realtime terpusat, dipasang sekali di root (App.tsx). Event dari
 * Reverb hanya sinyal: di sini diterjemahkan menjadi invalidasi cache React
 * Query, lalu data diambil ulang lewat REST seperti biasa.
 *
 * - `disaster-alerts` (publik): selalu, termasuk pengunjung tanpa login.
 * - `announcements` (publik): selalu. Bar pengumuman yang sedang tampil
 *   dimuat ulang (tersebar acak), menu Pengumuman milik Staf lewat sinyal.
 * - Channel akun: selama ada sesi login (akun aktif, tidak wajib ganti
 *   kata sandi; selain itu ditolak backend). Warga juga menerima perubahan
 *   suratnya dari sini.
 * - `letters.staff`: akun non-warga, perubahan surat di semua antrean.
 * - `citizen-data-submissions.staff` (Staf, Kasi Pemerintahan) dan
 *   `area-requests.staff` (RT, RW, Kadus, Staf): antrean pengajuan data
 *   penduduk, aktivasi akun, dan ganti foto. Halamannya memuat data sendiri,
 *   jadi event diteruskan sebagai sinyal (realtimeSignals), bukan invalidasi.
 *   Warga pemilik permintaan menerimanya lewat channel akun: sesi diperiksa
 *   ulang (akun disetujui/diblokir, foto profil baru) dan statusnya dimuat ulang.
 * - `web-push-subscribers.staff` (Staf): perangkat berlangganan, berhenti,
 *   atau berganti status; daftar Pelanggan Notifikasi diinvalidasi.
 * - Akses akun berubah (dinonaktifkan, berganti peran, wajib ganti kata
 *   sandi) lewat channel akun: sesi diperiksa ulang, jadi akun nonaktif
 *   langsung keluar dan peran baru langsung memakai menunya.
 * Channel private ditinggalkan saat logout atau akun berganti.
 */
export function RealtimeBridge() {
  const { user, revalidateUser } = useAuth()
  const queryClient = useQueryClient()
  // Akun yang belum diverifikasi (is_active false) tetap boleh menerima
  // notifikasi: backend membuka /broadcasting/auth untuk akses terbatas.
  const eligible = Boolean(
    (user?.is_active || user?.account_verification) && !user.must_change_password,
  )
  const userId = eligible ? (user?.id ?? null) : null
  const isOfficial = eligible && user?.role !== 'warga'
  const reviewsSubmissions = isOfficial && SUBMISSION_REVIEWER_ROLES.has(user?.role ?? '')
  const holdsAreaRequests = isOfficial && AREA_REQUEST_ROLES.has(user?.role ?? '')
  const monitorsWebPush = isOfficial && WEB_PUSH_MONITOR_ROLES.has(user?.role ?? '')
  const letterRefresh = useMemo(() => createLetterRefresh(queryClient), [queryClient])
  const subscriberRefresh = useMemo(() => createSubscriberRefresh(queryClient), [queryClient])

  useEffect(() => () => letterRefresh.cancel(), [letterRefresh])
  useEffect(() => () => subscriberRefresh.cancel(), [subscriberRefresh])

  useEffect(
    () =>
      onRealtimeReconnect(() => {
        void queryClient.invalidateQueries({ predicate: (query) => query.meta?.realtime === true })
        ALL_REALTIME_SIGNALS.forEach(emitRealtimeSignal)
        invalidatePublicVillageInfo()
      }),
    [queryClient],
  )

  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>()

    const unsubscribe = subscribeRealtime(
      ['disaster-alerts'],
      { type: 'public', name: realtimeChannels.disasterAlerts },
      {
        [REALTIME_EVENTS.disasterAlertsChanged]: () => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.disasterAlerts.staffAll })

          const timer = setTimeout(() => {
            timers.delete(timer)
            void queryClient.invalidateQueries({ queryKey: queryKeys.disasterAlerts.public })
          }, Math.random() * PUBLIC_ALERT_REFRESH_JITTER_MS)
          timers.add(timer)
        },
      },
    )

    return () => {
      unsubscribe()
      timers.forEach((timer) => clearTimeout(timer))
    }
  }, [queryClient])

  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>()

    const unsubscribe = subscribeRealtime(
      ['announcements'],
      { type: 'public', name: realtimeChannels.announcements },
      {
        [REALTIME_EVENTS.announcementChanged]: () => {
          emitRealtimeSignal('announcements')

          const timer = setTimeout(() => {
            timers.delete(timer)
            invalidatePublicVillageInfo()
          }, Math.random() * PUBLIC_ANNOUNCEMENT_REFRESH_JITTER_MS)
          timers.add(timer)
        },
      },
    )

    return () => {
      unsubscribe()
      timers.forEach((timer) => clearTimeout(timer))
    }
  }, [])

  useEffect(() => {
    if (!userId) return undefined

    return subscribeRealtime(
      isOfficial ? ['notifications'] : ['notifications', 'letters'],
      { type: 'private', name: realtimeChannels.user(userId) },
      {
        [REALTIME_EVENTS.notificationCreated]: () => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all })
        },
        [REALTIME_EVENTS.accountChanged]: () => void revalidateUser(),
        [REALTIME_EVENTS.letterChanged]: letterRefresh.run,
        // Permintaan milik akun ini (aktivasi, ganti foto) diputuskan.
        [REALTIME_EVENTS.accountRegistrationChanged]: () => {
          emitAccountRegistrations()
          void revalidateUser()
        },
        [REALTIME_EVENTS.profilePhotoRequestChanged]: () => {
          emitProfilePhotoRequests()
          void revalidateUser()
        },
      },
    )
  }, [queryClient, userId, isOfficial, letterRefresh, revalidateUser])

  useEffect(() => {
    if (!userId || !isOfficial) return undefined

    return subscribeRealtime(
      ['letters'],
      { type: 'private', name: realtimeChannels.lettersStaff },
      { [REALTIME_EVENTS.letterChanged]: letterRefresh.run },
    )
  }, [userId, isOfficial, letterRefresh])

  useEffect(() => {
    if (!userId || !reviewsSubmissions) return undefined

    return subscribeRealtime(
      ['citizen-data-submissions'],
      { type: 'private', name: realtimeChannels.citizenDataSubmissionsStaff },
      {
        [REALTIME_EVENTS.citizenDataSubmissionChanged]: () =>
          emitRealtimeSignal('citizen-data-submissions'),
      },
    )
  }, [userId, reviewsSubmissions])

  useEffect(() => {
    if (!userId || !holdsAreaRequests) return undefined

    return subscribeRealtime(
      ['account-requests'],
      { type: 'private', name: realtimeChannels.areaRequestsStaff },
      {
        [REALTIME_EVENTS.accountRegistrationChanged]: emitAccountRegistrations,
        [REALTIME_EVENTS.profilePhotoRequestChanged]: emitProfilePhotoRequests,
      },
    )
  }, [userId, holdsAreaRequests])

  useEffect(() => {
    if (!userId || !monitorsWebPush) return undefined

    return subscribeRealtime(
      ['web-push-subscribers'],
      { type: 'private', name: realtimeChannels.webPushSubscribersStaff },
      { [REALTIME_EVENTS.webPushSubscriberChanged]: subscriberRefresh.run },
    )
  }, [userId, monitorsWebPush, subscriberRefresh])

  return null
}
