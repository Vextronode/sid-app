// ==========================================
// AuthContext.tsx
// Session & Logout - Backend v5.1
// Sanctum cookie-based authentication
// ==========================================

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import type { ReactNode } from 'react'

import { classifySessionError } from '@/features/halaman-galat/utils/sessionError'
import type { SessionError } from '@/features/halaman-galat/utils/sessionError'
import api from '@/lib/api'
import { ROLE_FORBIDDEN_EVENT } from '@/lib/authEvents'
import { HAL_LOGIN as LOGIN_PATH } from '@/lib/constants/routes'
import { queryClient } from '@/shared/lib/queryClient'
import type { ApiError, User } from '@/types'

export type AuthContextValue = {
  user: User | null
  isLoading: boolean
  isLoggingOut: boolean
  authError: string
  // Pemeriksaan sesi terakhir gagal karena server mati/pemeliharaan atau
  // koneksi putus, bukan karena belum login. ProtectedRoute menampilkan
  // SessionErrorPage alih-alih mengarahkan ke halaman masuk.
  sessionError: SessionError | null
  login: (user: User | null | undefined) => void
  logout: (options?: { onLoggedOut?: () => void }) => Promise<void>
  // silent: tanpa loader layar penuh (dipakai coba lagi otomatis).
  refreshUser: (options?: { silent?: boolean }) => Promise<User | null>
  // Memeriksa ulang akun tanpa loader (mis. menunggu verifikasi akun).
  revalidateUser: () => Promise<void>
  // Memperbarui sebagian field akun di layar tanpa memeriksa ulang sesi.
  patchUser: (fields: Partial<User>) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

const SESSION_ENDPOINT = '/api/user'
const LOGOUT_ENDPOINT = '/logout'
const CSRF_ENDPOINT = '/sanctum/csrf-cookie'

// GET /api/user mengembalikan akun langsung; bentuk { user } dan { data }
// diterima untuk kompatibilitas.
function resolveUser(response: { data?: { user?: User; data?: User } | User }): User | null {
  const data = response.data as { user?: User; data?: User } | undefined

  return data?.user ?? data?.data ?? (response.data as User | undefined) ?? null
}

function isAuthFailure(status: number | undefined) {
  return status === 401 || status === 403
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [authError, setAuthError] = useState('')
  const [sessionError, setSessionError] = useState<SessionError | null>(null)

  const refreshUser = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    if (!silent) setIsLoading(true)
    setAuthError('')

    try {
      const response = await api.get(SESSION_ENDPOINT)

      const currentUser = resolveUser(response)

      setSessionError(null)
      setUser(currentUser)

      return currentUser
    } catch (requestError) {
      const error = requestError as ApiError
      const status = error.response?.status

      if (isAuthFailure(status)) {
        queryClient.clear()
        setSessionError(null)
        setUser(null)
        return null
      }

      // Server/koneksi bermasalah: akun yang sudah tampil tidak dikosongkan.
      setSessionError(classifySessionError(requestError))
      setAuthError(error.response?.data?.message ?? 'Session tidak dapat diperiksa saat ini.')

      return null
    } finally {
      if (!silent) setIsLoading(false)
    }
  }, [])

  // Peran akun berubah di tempat lain (rotasi/turun jabatan oleh Staf) saat
  // pengguna masih membuka dashboard lama: endpoint menolak dengan
  // role_forbidden. Periksa akun tanpa loader; bila perannya memang berubah,
  // muat ulang ke halaman login, yang meneruskan ke dashboard peran baru.
  // Bila perannya sama (penolakan biasa), tidak ada yang dilakukan.
  const userRole = user?.role
  useEffect(() => {
    if (!userRole) return undefined

    let checking = false
    const handleRoleForbidden = async () => {
      if (checking) return
      checking = true
      try {
        const currentRole = resolveUser(await api.get(SESSION_ENDPOINT))?.role
        if (currentRole && currentRole !== userRole) {
          window.location.assign(LOGIN_PATH)
        }
      } catch {
        // Sesi berakhir ditangani pemanggil (401) atau pemeriksaan berikutnya.
      } finally {
        checking = false
      }
    }

    window.addEventListener(ROLE_FORBIDDEN_EVENT, handleRoleForbidden)
    return () => window.removeEventListener(ROLE_FORBIDDEN_EVENT, handleRoleForbidden)
  }, [userRole])

  // Pemeriksaan ulang akun tanpa loader: akun yang menunggu verifikasi
  // memanggilnya saat notifikasi keputusan masuk. Disetujui -> fitur penuh
  // terbuka; NIK diblokir -> sesi ditolak (403) dan pengguna keluar.
  const revalidateUser = useCallback(async () => {
    try {
      const currentUser = resolveUser(await api.get(SESSION_ENDPOINT))
      setUser(currentUser)
    } catch (requestError) {
      if (isAuthFailure((requestError as ApiError).response?.status)) {
        queryClient.clear()
        setUser(null)
      }
    }
  }, [])

  // Memperbarui sebagian field akun di layar (mis. photo_url setelah ganti
  // foto) tanpa memeriksa ulang sesi, yang akan memunculkan loader.
  const patchUser = useCallback((fields: Partial<User>) => {
    setUser((current) => (current ? { ...current, ...fields } : current))
  }, [])

  useEffect(() => {
    // Initial session check intentionally synchronizes
    // React state with the external authentication session.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshUser()
  }, [refreshUser])

  // Data ter-cache milik sesi sebelumnya tidak boleh terlihat oleh akun
  // berikutnya di browser yang sama.
  const applySession = useCallback((nextUser: User | null) => {
    queryClient.clear()
    setSessionError(null)
    setUser(nextUser)
  }, [])

  const login = useCallback(
    (loggedUser: User | null | undefined) => {
      setAuthError('')
      applySession(loggedUser ?? null)
    },
    [applySession],
  )

  // onLoggedOut (mis. pindah ke beranda) dan pengosongan user dijalankan dalam
  // satu transition. React Router v7 memindahkan lokasi lewat startTransition;
  // bila user dikosongkan di luar transition, React me-render user kosong di
  // halaman lama lebih dulu dan ProtectedRoute membuka halaman login.
  const logout = useCallback(
    async ({ onLoggedOut }: { onLoggedOut?: () => void } = {}) => {
      setIsLoggingOut(true)
      setAuthError('')

      const endSession = () => {
        startTransition(() => {
          onLoggedOut?.()
          applySession(null)
        })
      }

      // Cookie XSRF sudah ada sejak login, jadi langsung POST (satu round-trip).
      // Bila token kedaluwarsa (419), ambil cookie baru lalu ulangi di bawah.
      try {
        await api.post(LOGOUT_ENDPOINT)

        endSession()
      } catch (requestError) {
        const error = requestError as ApiError
        const status = error.response?.status

        if (isAuthFailure(status)) {
          endSession()
          return
        }

        if (status === 419) {
          await api.get(CSRF_ENDPOINT)
          await api.post(LOGOUT_ENDPOINT)

          endSession()
          return
        }

        setAuthError(error.response?.data?.message ?? 'Logout gagal. Silakan coba lagi.')

        throw error
      } finally {
        setIsLoggingOut(false)
      }
    },
    [applySession],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isLoggingOut,
      authError,
      sessionError,
      login,
      logout,
      refreshUser,
      revalidateUser,
      patchUser,
    }),
    [
      user,
      isLoading,
      isLoggingOut,
      authError,
      sessionError,
      login,
      logout,
      refreshUser,
      revalidateUser,
      patchUser,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// useAuth sengaja tetap berada di file ini agar struktur FE tetap sederhana.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.')
  }

  return context
}
