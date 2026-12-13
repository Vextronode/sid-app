import { createContext, Suspense, useCallback, useContext, useMemo, useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({
  initialUser: null as TestUser | null,
  isLoading: false,
  loginUser: null as TestUser | null,
  sessionError: null as { kind: string; status?: number } | null,
  refreshUser: vi.fn(),
}))

// AuthContext tiruan yang tetap menyimpan state, supaya login() memicu render
// ulang GuestRoute seperti di aplikasi sungguhan.
vi.mock('@/features/auth/contexts/AuthContext', async () => {
  const TestAuthContext = createContext<unknown>(null)

  function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState(auth.initialUser)
    const login = useCallback((loggedUser: TestUser | null) => setUser(loggedUser ?? null), [])
    const value = useMemo(
      () => ({
        user,
        isLoading: auth.isLoading,
        login,
        sessionError: auth.sessionError,
        refreshUser: auth.refreshUser,
      }),
      [user, login],
    )
    return <TestAuthContext.Provider value={value}>{children}</TestAuthContext.Provider>
  }

  return { AuthProvider, useAuth: () => useContext(TestAuthContext) }
})

vi.mock('@/features/auth/hooks/useLoginForm', () => ({
  useLoginForm: () => ({
    formData: { username: '', password: '' },
    errors: { username: '', password: '', general: '' },
    isLoading: false,
    handleChange: vi.fn(),
    handleSubmit: async (
      event: { preventDefault: () => void } | undefined,
      onSuccess: (user: TestUser | null) => Promise<void>,
    ) => {
      event?.preventDefault()
      await onSuccess(auth.loginUser)
    },
  }),
}))

vi.mock('@/features/auth/components/AccountVerificationPage', () => ({
  AccountVerificationPage: ({ verification }: { verification: { status: string } }) => (
    <p>Status verifikasi: {verification.status}</p>
  ),
}))

import { AuthProvider } from '@/features/auth/contexts/AuthContext'
import LoginPage from '@/pages/LoginPage'
import type { UserRole } from '@/types'

import { GuestRoute, ProtectedRoute } from './App'
import type { ReactNode } from 'react'
import { present } from '@/test/fixtures'

type TestUser = {
  id?: number
  role: string
  must_change_password?: boolean
  account_verification?: { status: string }
}

function CurrentPath() {
  const location = useLocation()
  return <p data-testid="current-path">{location.pathname + location.search}</p>
}

const currentPath = () => screen.getByTestId('current-path').textContent

function renderAt(entry: string, allowedRoles: UserRole[] = ['warga']) {
  const guarded = (
    <ProtectedRoute allowedRoles={allowedRoles}>
      <p>Halaman terlindungi</p>
    </ProtectedRoute>
  )

  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/jenis-surat" element={guarded} />
          <Route path="/pengajuan-surat/:kode" element={guarded} />
          <Route
            path="/login"
            element={
              <GuestRoute>
                <LoginPage />
              </GuestRoute>
            }
          />
          <Route path="*" element={<CurrentPath />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}

beforeEach(() => {
  auth.initialUser = null
  auth.isLoading = false
  auth.loginUser = null
  auth.sessionError = null
  auth.refreshUser.mockReset()
  auth.refreshUser.mockResolvedValue(null)
})

describe('ProtectedRoute', () => {
  it('sends guests to login with the target as ?redirect=', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/jenis-surat']}>
          <Routes>
            <Route
              path="/jenis-surat"
              element={
                <ProtectedRoute allowedRoles={['warga']}>
                  <p>Halaman terlindungi</p>
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<CurrentPath />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    )
    expect(currentPath()).toBe('/login?redirect=%2Fjenis-surat')
  })

  it('includes the query string of the target', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/pengajuan-surat/SKD?draft=1']}>
          <Routes>
            <Route
              path="/pengajuan-surat/:kode"
              element={
                <ProtectedRoute allowedRoles={['warga']}>
                  <p>Halaman terlindungi</p>
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<CurrentPath />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    )
    expect(currentPath()).toBe('/login?redirect=%2Fpengajuan-surat%2FSKD%3Fdraft%3D1')
  })

  it('shows the service status page, not the login page, when the server cannot check the session', async () => {
    auth.sessionError = { kind: 'unavailable', status: 503 }

    renderAt('/jenis-surat')

    expect(
      screen.getByRole('heading', { name: 'Layanan sedang tidak tersedia' }),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('current-path')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi sekarang' }))

    // Coba lagi tanpa loader layar penuh.
    expect(auth.refreshUser).toHaveBeenCalledWith({ silent: true })
    expect(screen.getByText('Menghubungkan ke server…')).toBeInTheDocument()
    // Masih gagal: hitung mundur ke percobaan berikutnya dimulai lagi.
    expect(await screen.findByText(/Mencoba lagi dalam \d+ detik/)).toBeInTheDocument()
  })

  it('renders the page for a user with an allowed role', () => {
    auth.initialUser = { role: 'warga' }
    renderAt('/jenis-surat')
    expect(screen.getByText('Halaman terlindungi')).toBeInTheDocument()
  })

  it('sends an official opening a warga letter page to their own letter page, not the public home', () => {
    auth.initialUser = { role: 'rt' }
    renderAt('/jenis-surat')
    expect(currentPath()).toBe('/admin/surat-saya')
  })

  it('sends staf_sid opening a warga letter page to their own Surat Saya', () => {
    auth.initialUser = { role: 'staf_sid' }
    renderAt('/jenis-surat')
    expect(currentPath()).toBe('/admin/surat-saya')
  })

  it('still sends users with a temporary password to /change-password', () => {
    auth.initialUser = { role: 'warga', must_change_password: true }
    renderAt('/jenis-surat')
    expect(currentPath()).toBe('/change-password')
  })

  it('shows only the verification status page to an unverified warga', async () => {
    auth.initialUser = { role: 'warga', account_verification: { status: 'pending' } }
    render(
      <Suspense fallback={null}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/jenis-surat']}>
            <Routes>
              <Route
                path="/jenis-surat"
                element={
                  <ProtectedRoute allowedRoles={['warga']}>
                    <p>Halaman terlindungi</p>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </Suspense>,
    )

    expect(await screen.findByText('Status verifikasi: pending')).toBeInTheDocument()
    expect(screen.queryByText('Halaman terlindungi')).not.toBeInTheDocument()
  })
})

describe('GuestRoute', () => {
  it('shows the login page to guests', () => {
    renderAt('/login?redirect=%2Fjenis-surat')
    expect(screen.getByRole('heading', { name: 'Masuk ke SIDUTama' })).toBeInTheDocument()
  })

  it('sends a logged-in warga to an allowed redirect target', () => {
    auth.initialUser = { role: 'warga' }
    renderAt('/login?redirect=%2Fjenis-surat')
    expect(screen.getByText('Halaman terlindungi')).toBeInTheDocument()
  })

  it.each([
    ['warga', '/login', '/surat-saya'],
    ['warga', '/login?redirect=%2F%2Fevil.com', '/surat-saya'],
    ['warga', '/login?redirect=%2Fadmin%2Frt', '/surat-saya'],
    ['rt', '/login?redirect=%2Fjenis-surat', '/admin/surat-saya'],
    ['rt', '/login', '/admin/rt'],
    ['kepala_desa', '/login', '/admin/kades'],
  ])('role %s at %s still goes to %s', (role, entry, expected) => {
    auth.initialUser = { role }
    renderAt(entry)
    expect(currentPath()).toBe(expected)
  })

  it('sends users with a temporary password to /change-password before any redirect', () => {
    auth.initialUser = { role: 'warga', must_change_password: true }
    renderAt('/login?redirect=%2Fjenis-surat')
    expect(currentPath()).toBe('/change-password')
  })
})

describe('login flow inside GuestRoute', () => {
  it('returns warga to the redirect target after login', async () => {
    auth.loginUser = { id: 1, role: 'warga' }
    const { container } = renderAt('/login?redirect=%2Fjenis-surat')

    fireEvent.submit(present(container.querySelector('form')))

    expect(await screen.findByText('Halaman terlindungi')).toBeInTheDocument()
  })

  it('sends an official to their own letter page after logging in from a letter link', async () => {
    auth.loginUser = { id: 2, role: 'rt' }
    const { container } = renderAt('/login?redirect=%2Fjenis-surat')

    fireEvent.submit(present(container.querySelector('form')))

    expect(await screen.findByTestId('current-path')).toHaveTextContent('/admin/surat-saya')
  })
})
