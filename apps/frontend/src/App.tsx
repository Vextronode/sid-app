import { lazy, Suspense } from 'react'
import type { ComponentType, ReactNode } from 'react'
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  useLocation,
  useSearchParams,
} from 'react-router-dom'
import { AuthProvider, useAuth } from '@/features/auth/contexts/AuthContext'
import type { UserRole } from '@/types'
import { buildLoginPath, resolveLoginRedirect } from '@/features/auth/utils/loginRedirect'
import {
  HAL_AJUKAN_SURAT,
  HAL_AKSESIBILITAS,
  HAL_BPD,
  HAL_DAFTAR,
  HAL_GANTI_PASSWORD,
  HAL_KEBIJAKAN_PRIVASI,
  HAL_LEMBAGA,
  HAL_LOGIN,
  HAL_LUPA_PASSWORD,
  HAL_LUPA_PASSWORD_NIK,
  HAL_PENGAJUAN_DATA,
  HAL_PENGAJUAN_SURAT,
  HAL_PPID,
  HAL_PROFIL_PEJABAT,
  HAL_PROFIL_WARGA,
  HAL_RESET_PASSWORD,
  HAL_STATUS_SURAT,
  HAL_SURAT_SAYA,
} from '@/lib/constants/routes'
import { PageLoader } from '@/components/ui/PageLoader'
import { ScrollToTop } from '@/components/layout/ScrollToTop'

// Beranda dan layout publik tetap statis agar halaman pertama tidak
// menunggu chunk tambahan; halaman lain dimuat per-route.
import { BerandaPage } from '@/pages/BerandaPage'
import { MainLayout } from '@/components/layout/MainLayout'
import { BerandaLayout } from '@/features/beranda/components/BerandaLayout'
import { OfficialLayout } from '@/components/layout/OfficialLayout'
import {
  SELF_LETTER_ROLES,
  SELF_LETTER_ROUTE,
} from '@/features/notifikasi/utils/notificationTarget'
import {
  CitizenBusinessAccessGate,
  DATA_USAHA_ROUTE,
} from '@/features/data-usaha/components/CitizenBusinessAccessGate'
import {
  DATA_CPMI_ROUTE,
  MigrantWorkerAccessGate,
} from '@/features/data-cpmi/components/MigrantWorkerAccessGate'
import { getOperatorAllowedRoles } from '@/features/operator-desa/constants/roleNavigation'
import { RealtimeBridge } from '@/features/realtime/components/RealtimeBridge'
import { letterTargetForRole, roleHomePath } from '@/features/auth/utils/letterLinks'
// Halaman galat dimuat statis: justru dibutuhkan saat potongan halaman lain
// gagal dimuat (offline, aplikasi baru dirilis ulang, server mati).
import { ErrorBoundary } from '@/features/halaman-galat/components/ErrorBoundary'
import { NotFoundPage } from '@/features/halaman-galat/components/NotFoundPage'
import { SessionErrorPage } from '@/features/halaman-galat/components/SessionErrorPage'

// Halaman yang diekspor dengan nama (bukan default) dimuat lazy.
const lazyNamed = <K extends string, P extends object>(
  loader: () => Promise<Record<K, ComponentType<P>>>,
  name: K,
) => lazy(() => loader().then((module) => ({ default: module[name] })))

const LoginPage = lazy(() => import('@/pages/LoginPage'))
const AccountVerificationPage = lazyNamed(
  () => import('@/features/auth/components/AccountVerificationPage'),
  'AccountVerificationPage',
)
const DetailBeritaPage = lazyNamed(() => import('@/pages/DetailBeritaPage'), 'DetailBeritaPage')
const BeritaPage = lazyNamed(() => import('@/pages/BeritaPage'), 'BeritaPage')
const ProfilDesaPage = lazyNamed(() => import('@/pages/ProfilDesaPage'), 'ProfilDesaPage')
const OrganisasiDesaPage = lazyNamed(
  () => import('@/pages/OrganisasiDesaPage'),
  'OrganisasiDesaPage',
)
const PengajuanSuratPage = lazyNamed(
  () => import('@/pages/PengajuanSuratPage'),
  'PengajuanSuratPage',
)
const DaftarSurat = lazyNamed(() => import('@/pages/DaftarSurat'), 'DaftarSurat')
const RegisterPage = lazy(() => import('@/pages/RegisterPage'))
const PengajuanDataPage = lazy(() => import('@/pages/PengajuanDataPage'))
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'))
const PasswordResetRequestPage = lazy(() => import('@/pages/PasswordResetRequestPage'))
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'))
const GantiPasswordPage = lazy(() => import('@/pages/GantiPasswordPage'))
const JenisSuratPage = lazy(() => import('@/pages/JenisSuratPage'))
const ProfilePage = lazy(() => import('@/pages/ProfilePage'))
const DaftarSuratSayaPage = lazy(() => import('@/pages/DaftarSuratSayaPage'))
const KelolaWilayahPage = lazy(() => import('@/pages/admin/KelolaWilayahPage'))
const KelolaPekerjaanPage = lazy(() => import('@/pages/admin/KelolaPekerjaanPage'))
const KelolaDisabilitasPenyakitPage = lazy(
  () => import('@/pages/admin/KelolaDisabilitasPenyakitPage'),
)
const KelolaPeraturanPage = lazy(() => import('@/pages/admin/KelolaPeraturanPage'))
const KelolaPengumumanPage = lazy(() => import('@/pages/admin/KelolaPengumumanPage'))
const KelolaHalamanInfoPage = lazy(() => import('@/pages/admin/KelolaHalamanInfoPage'))

// Halaman informasi (D6): Kebijakan privasi, Aksesibilitas, PPID.
const InfoPage = lazyNamed(() => import('@/features/info/components/InfoPage'), 'InfoPage')

// RT — approver tahap 1
// RW — monitoring
const RTDashboardPage = lazy(() => import('@/pages/admin/RTDashboardPage'))
const RTListPage = lazy(() => import('@/pages/admin/RTListPage'))
const RWDashboardPage = lazy(() => import('@/pages/admin/RWDashboardPage'))
const RWListPage = lazy(() => import('@/pages/admin/RWListPage'))
const AdminProfilePage = lazy(() => import('@/pages/admin/AdminProfilePage'))

// Kadus — monitoring saja
const KadusDashboardPage = lazy(() => import('@/pages/admin/KadusDashboardPage'))
const KadusListPage = lazy(() => import('@/pages/admin/KadusListPage'))

// Kades — approver tahap 2
const KadesDashboardPage = lazy(() => import('@/pages/admin/KadesDashboardPage'))
const KadesListPage = lazy(() => import('@/pages/admin/KadesListPage'))

// Operator roles share the overview and letter list; management routes
// are restricted according to their backend capabilities.
const OperatorDesaDashboardPage = lazy(() => import('@/pages/admin/OperatorDesaDashboardPage'))
const DataWargaAccessPage = lazy(() => import('@/pages/admin/DataWargaAccessPage'))
const DataWargaReadOnlyPage = lazy(() => import('@/pages/admin/DataWargaReadOnlyPage'))
const DataUsahaWargaPage = lazy(() => import('@/pages/admin/DataUsahaWargaPage'))
const DataUsahaWargaDetailPage = lazy(() => import('@/pages/admin/DataUsahaWargaDetailPage'))
const DataCpmiPage = lazy(() => import('@/pages/admin/DataCpmiPage'))
const DataCpmiDetailPage = lazy(() => import('@/pages/admin/DataCpmiDetailPage'))
const ManajemenAkunPage = lazy(() => import('@/pages/admin/ManajemenAkunPage'))
const PengajuanResetPage = lazy(() => import('@/pages/admin/PengajuanResetPage'))
const PengajuanDataPendudukPage = lazy(() => import('@/pages/admin/PengajuanDataPendudukPage'))
const KelolaBeritaPage = lazy(() => import('@/pages/admin/KelolaBeritaPage'))
const KelolaProfilDesaPage = lazy(() => import('@/pages/admin/KelolaProfilDesaPage'))
const OrganisasiBpdPage = lazy(() => import('@/pages/admin/OrganisasiBpdPage'))
const OrganisasiLembagaPage = lazy(() => import('@/pages/admin/OrganisasiLembagaPage'))
const OperatorSuratListPage = lazy(() => import('@/pages/admin/OperatorSuratListPage'))

const ApprovalSettingPage = lazy(() => import('@/pages/admin/ApprovalSettingPage'))
const ApprovalFlowsPage = lazy(() => import('@/pages/admin/ApprovalFlowsPage'))
const ActivityLogPage = lazy(() => import('@/pages/admin/ActivityLogPage'))
const IntegrasiPage = lazy(() => import('@/pages/admin/IntegrasiPage'))
const PelangganNotifikasiPage = lazy(() => import('@/pages/admin/PelangganNotifikasiPage'))
const PejabatDesaPage = lazy(() => import('@/pages/admin/PejabatDesaPage'))
const SuratSayaPejabatPage = lazy(() => import('@/pages/admin/SuratSayaPejabatPage'))
const NotificationRedirectPage = lazy(() => import('@/pages/NotificationRedirectPage'))

const KADES_APPROVER_ROLES: UserRole[] = ['kepala_desa', 'sekretaris_desa']
// Semua peran pejabat; halaman profil terbuka untuk semuanya.
const OFFICIAL_ROLES: UserRole[] = [
  'rt',
  'rw',
  'kadus',
  ...KADES_APPROVER_ROLES,
  'kasi_pemerintahan',
  'kaur_tu_umum',
  'staf_sid',
]

// Route khusus untuk user yang belum login.
// Jika user sudah login, arahkan ke halaman sesuai role.
// ?redirect= yang diizinkan untuk role didahulukan (K4).
export const GuestRoute = ({ children }: { children: ReactNode }) => {
  const { user, isLoading } = useAuth()
  const [searchParams] = useSearchParams()

  if (isLoading) {
    return <PageLoader fullscreen />
  }

  if (user) {
    if (user.must_change_password) {
      return <Navigate to={HAL_GANTI_PASSWORD} replace />
    }

    const redirectTo = resolveLoginRedirect(searchParams.get('redirect'), user.role)
    if (redirectTo) {
      return <Navigate to={redirectTo} replace />
    }

    return <Navigate to={roleHomePath(user.role)} replace />
  }

  return children
}

// Route yang hanya bisa diakses oleh user yang sudah login.
// Belum login -> ke halaman login sambil membawa tujuan (?redirect=, K4).
export const ProtectedRoute = ({
  children,
  allowedRoles = [],
}: {
  children: ReactNode
  allowedRoles?: UserRole[]
}) => {
  const { user, isLoading, sessionError, refreshUser } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <PageLoader fullscreen />
  }

  if (!user) {
    // Sesi tidak bisa diperiksa karena server mati atau koneksi putus: bukan
    // berarti belum login, jadi tidak dilempar ke halaman masuk.
    if (sessionError) {
      return <SessionErrorPage error={sessionError} onRetry={() => refreshUser({ silent: true })} />
    }

    return <Navigate to={buildLoginPath(location.pathname + location.search)} replace />
  }

  // Backend menolak semua endpoint lain sampai kata sandi sementara diganti.
  if (user.must_change_password) {
    return <Navigate to={HAL_GANTI_PASSWORD} replace />
  }

  // Pendaftar yang belum diverifikasi hanya boleh membuka notifikasi
  // (backend: 403 account_unverified), jadi semua halaman yang butuh login
  // menjadi halaman status verifikasi.
  if (user.account_verification) {
    return <AccountVerificationPage verification={user.account_verification} />
  }

  // Peran lain: halaman surat warga ke padanannya (Surat Saya pejabat),
  // selain itu ke halaman awal perannya, bukan ke beranda publik.
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    const fallback = letterTargetForRole(location.pathname, user.role)

    return (
      <Navigate to={fallback === location.pathname ? roleHomePath(user.role) : fallback} replace />
    )
  }

  return children
}

// Pindah halaman: header/sidebar tetap, hanya area konten yang memuat.
const PageLoading = () => <PageLoader />

// Layout route: layout tetap terpasang saat pindah halaman, hanya isi
// (Outlet) yang berganti. Suspense di dalam layout membuat header/sidebar
// tetap tampil selama chunk halaman dimuat. ErrorBoundary di dalam layout:
// halaman yang crash atau gagal dimuat diganti halaman galat tanpa
// menghilangkan header/sidebar, dan dilupakan begitu pindah halaman.
function PublicShell() {
  const { pathname } = useLocation()

  return (
    <MainLayout>
      <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<PageLoading />}>
          <Outlet />
        </Suspense>
      </ErrorBoundary>
    </MainLayout>
  )
}

function OfficialShell() {
  const { pathname } = useLocation()
  const { user } = useAuth()

  return (
    <ProtectedRoute allowedRoles={OFFICIAL_ROLES}>
      <OfficialLayout>
        <ErrorBoundary
          resetKey={pathname}
          variant="panel"
          homeHref={roleHomePath(user?.role)}
          homeLabel="Ke Ringkasan"
        >
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </OfficialLayout>
    </ProtectedRoute>
  )
}

// Halaman tanpa layout route (beranda, warga, login): galatnya tampil sebagai
// halaman mandiri, juga dilupakan saat pindah halaman.
function RoutesErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()

  return (
    <ErrorBoundary resetKey={pathname} standalone>
      {children}
    </ErrorBoundary>
  )
}

export default function App() {
  return (
    <AuthProvider>
      {/* Realtime (Reverb): sinyal -> invalidasi cache React Query. */}
      <RealtimeBridge />
      <BrowserRouter>
        <ScrollToTop />
        <RoutesErrorBoundary>
          <Suspense fallback={<PageLoader fullscreen />}>
            <Routes>
              {/* ===== HALAMAN PUBLIK ===== */}
              <Route
                path="/"
                element={
                  <BerandaLayout>
                    <BerandaPage />
                  </BerandaLayout>
                }
              />
              <Route element={<PublicShell />}>
                <Route path="/berita" element={<BeritaPage />} />
                <Route path="/berita/:id" element={<DetailBeritaPage />} />
                <Route path="/profil-desa" element={<ProfilDesaPage />} />
                <Route path={HAL_BPD} element={<OrganisasiDesaPage variant="bpd" />} />
                <Route path={HAL_LEMBAGA} element={<OrganisasiDesaPage variant="lembaga" />} />
                <Route
                  path="/peraturan-desa"
                  element={<Navigate to="/profil-desa#peraturan-desa" replace />}
                />

                {/* Halaman informasi (D6); isian khas desa dari menu Halaman Informasi. */}
                {[
                  [HAL_KEBIJAKAN_PRIVASI, 'kebijakan-privasi'],
                  [HAL_AKSESIBILITAS, 'aksesibilitas'],
                  [HAL_PPID, 'ppid'],
                ].map(([path, page]) => (
                  <Route key={path} path={path} element={<InfoPage page={page} />} />
                ))}

                {/* Alamat yang tidak dikenal: 404 dengan header dan footer desa. */}
                <Route path="*" element={<NotFoundPage />} />
              </Route>

              {/* ===== WARGA ===== */}
              <Route
                path={HAL_SURAT_SAYA}
                element={
                  <ProtectedRoute allowedRoles={['warga']}>
                    <JenisSuratPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path={HAL_AJUKAN_SURAT}
                element={
                  <ProtectedRoute allowedRoles={['warga']}>
                    <DaftarSurat />
                  </ProtectedRoute>
                }
              />

              <Route
                path={HAL_PENGAJUAN_SURAT}
                element={
                  <ProtectedRoute allowedRoles={['warga']}>
                    <PengajuanSuratPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path={`${HAL_PENGAJUAN_SURAT}/:kode`}
                element={
                  <ProtectedRoute allowedRoles={['warga']}>
                    <PengajuanSuratPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path={HAL_STATUS_SURAT}
                element={
                  <ProtectedRoute allowedRoles={['warga']}>
                    <DaftarSuratSayaPage />
                  </ProtectedRoute>
                }
              />

              {/* ===== PEJABAT DESA =====
              Satu layout route untuk semua halaman pejabat: navbar/sidebar,
              notifikasi, dan data wilayah tetap terpasang saat pindah halaman.
              OfficialLayout memilih sidebar operator untuk Kasi/Kaur/Petugas
              Desa dan bilah atas untuk RT/RW/Kadus/Kades/Sekdes. */}
              <Route element={<OfficialShell />}>
                {/* RT — approve tahap 1 */}
                <Route
                  path="/admin/rt"
                  element={
                    <ProtectedRoute allowedRoles={['rt']}>
                      <RTDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/rt/manajemen-akun"
                  element={
                    <ProtectedRoute allowedRoles={['rt']}>
                      <ManajemenAkunPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/rt/data-penduduk"
                  element={
                    <ProtectedRoute allowedRoles={['rt']}>
                      <DataWargaReadOnlyPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/rt/surat"
                  element={
                    <ProtectedRoute allowedRoles={['rt']}>
                      <RTListPage />
                    </ProtectedRoute>
                  }
                />

                {/* RW — monitoring */}
                <Route
                  path="/admin/rw"
                  element={
                    <ProtectedRoute allowedRoles={['rw']}>
                      <RWDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/rw/manajemen-akun"
                  element={
                    <ProtectedRoute allowedRoles={['rw']}>
                      <ManajemenAkunPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/rw/data-penduduk"
                  element={
                    <ProtectedRoute allowedRoles={['rw']}>
                      <DataWargaReadOnlyPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/rw/surat"
                  element={
                    <ProtectedRoute allowedRoles={['rw']}>
                      <RWListPage />
                    </ProtectedRoute>
                  }
                />

                {/* Kadus — monitoring saja */}
                <Route
                  path="/admin/kadus"
                  element={
                    <ProtectedRoute allowedRoles={['kadus']}>
                      <KadusDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kadus/manajemen-akun"
                  element={
                    <ProtectedRoute allowedRoles={['kadus']}>
                      <ManajemenAkunPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kadus/data-penduduk"
                  element={
                    <ProtectedRoute allowedRoles={['kadus']}>
                      <DataWargaReadOnlyPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kadus/surat"
                  element={
                    <ProtectedRoute allowedRoles={['kadus']}>
                      <KadusListPage />
                    </ProtectedRoute>
                  }
                />

                {/* Kepala Desa — approve */}
                <Route
                  path="/admin/kades"
                  element={
                    <ProtectedRoute allowedRoles={KADES_APPROVER_ROLES}>
                      <KadesDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kades/data-penduduk"
                  element={
                    <ProtectedRoute allowedRoles={KADES_APPROVER_ROLES}>
                      <DataWargaReadOnlyPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kades/surat"
                  element={
                    <ProtectedRoute allowedRoles={KADES_APPROVER_ROLES}>
                      <KadesListPage />
                    </ProtectedRoute>
                  }
                />

                {/* Profil terbuka untuk semua pejabat. */}
                <Route path={HAL_PROFIL_PEJABAT} element={<AdminProfilePage />} />

                {/* Pengajuan surat pribadi oleh pejabat (bukan Staf SIDUTama). */}
                <Route
                  path={SELF_LETTER_ROUTE}
                  element={
                    <ProtectedRoute allowedRoles={SELF_LETTER_ROLES}>
                      <SuratSayaPejabatPage />
                    </ProtectedRoute>
                  }
                />

                {/* OPERATOR DESA — Kasi Pemerintahan, Kaur TU Umum, Staf SIDUTama.
                Halaman pengelolaan dibatasi sesuai kapabilitas backend. */}
                <Route
                  path="/admin/operator-desa"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/operator-desa')}>
                      <OperatorDesaDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/operator-desa/surat"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/operator-desa/surat')}
                    >
                      <OperatorSuratListPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/data-warga"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/data-warga')}>
                      <DataWargaAccessPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/pengajuan-data"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/pengajuan-data')}>
                      <PengajuanDataPendudukPage />
                    </ProtectedRoute>
                  }
                />
                {/* Data Usaha Warga: peran operator, lalu hak akses dari backend. */}
                {[DATA_USAHA_ROUTE, `${DATA_USAHA_ROUTE}/:id`].map((path) => (
                  <Route
                    key={path}
                    path={path}
                    element={
                      <ProtectedRoute allowedRoles={getOperatorAllowedRoles(DATA_USAHA_ROUTE)}>
                        <CitizenBusinessAccessGate>
                          {path === DATA_USAHA_ROUTE ? (
                            <DataUsahaWargaPage />
                          ) : (
                            <DataUsahaWargaDetailPage />
                          )}
                        </CitizenBusinessAccessGate>
                      </ProtectedRoute>
                    }
                  />
                ))}
                {/* Data CPMI: peran operator, lalu hak akses dari backend. */}
                {[DATA_CPMI_ROUTE, `${DATA_CPMI_ROUTE}/:id`].map((path) => (
                  <Route
                    key={path}
                    path={path}
                    element={
                      <ProtectedRoute allowedRoles={getOperatorAllowedRoles(DATA_CPMI_ROUTE)}>
                        <MigrantWorkerAccessGate>
                          {path === DATA_CPMI_ROUTE ? <DataCpmiPage /> : <DataCpmiDetailPage />}
                        </MigrantWorkerAccessGate>
                      </ProtectedRoute>
                    }
                  />
                ))}
                <Route
                  path="/admin/manajemen-user"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/manajemen-user')}>
                      <ManajemenAkunPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/pengajuan-reset"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/pengajuan-reset')}
                    >
                      <PengajuanResetPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kelola-berita"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/kelola-berita')}>
                      <KelolaBeritaPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kelola-wilayah"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/kelola-wilayah')}>
                      <KelolaWilayahPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kelola-pekerjaan"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/kelola-pekerjaan')}
                    >
                      <KelolaPekerjaanPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kelola-disabilitas-penyakit"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/kelola-disabilitas-penyakit')}
                    >
                      <KelolaDisabilitasPenyakitPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kelola-peraturan"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/kelola-peraturan')}
                    >
                      <KelolaPeraturanPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/pengumuman"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/pengumuman')}>
                      <KelolaPengumumanPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/halaman-informasi"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/halaman-informasi')}
                    >
                      <KelolaHalamanInfoPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/organisasi/bpd"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/organisasi/bpd')}>
                      <OrganisasiBpdPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/organisasi/lembaga"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/organisasi/lembaga')}
                    >
                      <OrganisasiLembagaPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/kelola-profil-desa"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/kelola-profil-desa')}
                    >
                      <KelolaProfilDesaPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/pejabat-desa"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/pejabat-desa')}>
                      <PejabatDesaPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/pengaturan-persetujuan"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/pengaturan-persetujuan')}
                    >
                      <ApprovalSettingPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/alur-persetujuan"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/alur-persetujuan')}
                    >
                      <ApprovalFlowsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/log-aktivitas"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/log-aktivitas')}>
                      <ActivityLogPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/pelanggan-notifikasi"
                  element={
                    <ProtectedRoute
                      allowedRoles={getOperatorAllowedRoles('/admin/pelanggan-notifikasi')}
                    >
                      <PelangganNotifikasiPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/integrasi"
                  element={
                    <ProtectedRoute allowedRoles={getOperatorAllowedRoles('/admin/integrasi')}>
                      <IntegrasiPage />
                    </ProtectedRoute>
                  }
                />

                {/* /admin/... yang tidak dikenal: 404 di dalam layout pejabat. */}
                <Route path="/admin/*" element={<NotFoundPage variant="panel" />} />
              </Route>
              <Route
                path={HAL_DAFTAR}
                element={
                  <GuestRoute>
                    <RegisterPage />
                  </GuestRoute>
                }
              />
              {/* Pengajuan data penduduk: untuk warga yang belum terdata (tanpa login). */}
              <Route
                path={HAL_PENGAJUAN_DATA}
                element={
                  <GuestRoute>
                    <PengajuanDataPage />
                  </GuestRoute>
                }
              />
              <Route
                path={HAL_LUPA_PASSWORD}
                element={
                  <GuestRoute>
                    <ForgotPasswordPage />
                  </GuestRoute>
                }
              />

              {/* Lupa kata sandi tanpa email: NIK + tanggal lahir, disetujui Staf SIDUTama. */}
              <Route
                path={HAL_LUPA_PASSWORD_NIK}
                element={
                  <GuestRoute>
                    <PasswordResetRequestPage />
                  </GuestRoute>
                }
              />

              {/* Tujuan tautan reset kata sandi yang dikirim backend lewat email. */}
              <Route
                path={HAL_RESET_PASSWORD}
                element={
                  <GuestRoute>
                    <ResetPasswordPage />
                  </GuestRoute>
                }
              />

              {/* Wajib ganti kata sandi sementara; halaman ini menjaga aksesnya sendiri. */}
              <Route path={HAL_GANTI_PASSWORD} element={<GantiPasswordPage />} />

              {/* Tujuan klik notifikasi push; diteruskan sesuai peran. */}
              <Route
                path="/buka-notifikasi"
                element={
                  <ProtectedRoute>
                    <NotificationRedirectPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path={HAL_PROFIL_WARGA}
                element={
                  <ProtectedRoute allowedRoles={['warga']}>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* ===== LOGIN ===== */}
              <Route
                path={HAL_LOGIN}
                element={
                  <GuestRoute>
                    <LoginPage />
                  </GuestRoute>
                }
              />
            </Routes>
          </Suspense>
        </RoutesErrorBoundary>
      </BrowserRouter>
    </AuthProvider>
  )
}
