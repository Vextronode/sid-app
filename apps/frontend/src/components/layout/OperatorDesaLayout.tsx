// ==========================================
// OperatorDesaLayout.tsx
// Layout sidebar untuk semua pejabat: RT, RW, Kadus, Kades, Sekdes,
// Kasi Pemerintahan, Kaur TU & Umum, dan Staf SIDUTama.
// Styling menggunakan Global CSS SID; sidebar dan topbar memakai token
// publik (.bd-theme dari beranda.css) dengan lambang + nama desa.
// ==========================================

import '@/styles/beranda.css'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Accessibility,
  Bell,
  BellRing,
  BriefcaseBusiness,
  ScrollText,
  LayoutGrid,
  FilePlus,
  FileText,
  Globe,
  History,
  Users,
  UserCog,
  UserRoundCog,
  Building2,
  MapPinned,
  Newspaper,
  LogOut,
  BookOpenText,
  Megaphone,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Plane,
  Plug,
  RotateCcw,
  Settings,
  Store,
  UserCircle,
  UserPlus,
  Workflow,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { WilayahMasterProvider } from '@/features/kelola-wilayah/hooks/WilayahMasterProvider'
import { useAuth } from '@/features/auth/contexts/AuthContext'
import { useLogoutToBeranda } from '@/features/auth/hooks/useLogoutToBeranda'
import { getBerandaContent } from '@/features/beranda/berandaContent'
import { BerandaBrand } from '@/features/beranda/components/BerandaBrand'
import NotificationPopover from '@/features/notifikasi/components/NotificationPopover'
import useNotifications from '@/features/notifikasi/hooks/useNotifications'
import {
  canOpenOperatorRoute,
  getOperatorAllowedRoles,
  OPERATOR_ROUTE_CAPABILITIES,
} from '@/features/operator-desa/constants/roleNavigation'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { STAF_APP_LABEL } from '@/lib/constants/app'
import { HAL_BERANDA } from '@/lib/constants/routes'

// Lebar layar yang memakai sidebar ponsel (sama dengan breakpoint CSS).
const MOBILE_QUERY = '(max-width: 639px)'
const COLLAPSED_STORAGE_KEY = 'sid-operator-sidebar-collapsed'

function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function matchesMobile() {
  return typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_QUERY).matches
}

// Desktop: sidebar diciutkan/diperluas manual dan diingat di browser.
// Ponsel: sidebar selalu ciut, dibuka sementara dan otomatis ciut lagi
// setelah pindah halaman.
function useSidebarState(pathname: string) {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  // Path saat sidebar ponsel dibuka; begitu path berubah sidebar dianggap tertutup.
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null)
  const mobileOpen = mobileOpenPath === pathname
  const [isMobile, setIsMobile] = useState(matchesMobile)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined

    const query = window.matchMedia(MOBILE_QUERY)
    const handleChange = (event: MediaQueryListEvent) => {
      setIsMobile(event.matches)
      setMobileOpenPath(null)
    }

    query.addEventListener('change', handleChange)
    return () => query.removeEventListener('change', handleChange)
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0')
    } catch {
      // Penyimpanan browser tidak tersedia; status hanya berlaku di sesi ini.
    }
  }, [collapsed])

  useEffect(() => {
    if (!mobileOpen) return undefined

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpenPath(null)
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [mobileOpen])

  const isRail = isMobile ? !mobileOpen : collapsed

  return {
    isRail,
    isMobileOpen: isMobile && mobileOpen,
    toggle: () =>
      isMobile ? setMobileOpenPath(mobileOpen ? null : pathname) : setCollapsed((value) => !value),
    closeMobile: () => setMobileOpenPath(null),
  }
}

// Halaman per peran pejabat berbilah atas sebelumnya (RT, RW, Kadus,
// Kades & Sekdes), dengan label yang sama seperti menu operator.
const AREA_PREFIXES = ['/admin/rt', '/admin/rw', '/admin/kadus', '/admin/kades']

const areaItems = (label: string, suffix: string, icon: LucideIcon) =>
  AREA_PREFIXES.map((prefix) => `${prefix}${suffix}`)
    .filter((route) => route in OPERATOR_ROUTE_CAPABILITIES)
    .map((route) => ({ label, route, allowedRoles: getOperatorAllowedRoles(route), icon }))

const MENU_ITEMS = [
  ...areaItems('Ringkasan', '', LayoutGrid),
  ...areaItems('Permohonan Surat', '/surat', FileText),
  {
    label: 'Ringkasan',
    route: '/admin/operator-desa',
    allowedRoles: getOperatorAllowedRoles('/admin/operator-desa'),
    icon: LayoutGrid,
  },
  {
    label: 'Permohonan Surat',
    route: '/admin/operator-desa/surat',
    allowedRoles: getOperatorAllowedRoles('/admin/operator-desa/surat'),
    icon: FileText,
  },
  {
    label: 'Surat Saya',
    route: '/admin/surat-saya',
    allowedRoles: getOperatorAllowedRoles('/admin/surat-saya'),
    icon: FilePlus,
  },
  ...areaItems('Data Penduduk', '/data-penduduk', Users),
  {
    label: 'Data Penduduk',
    route: '/admin/data-warga',
    allowedRoles: getOperatorAllowedRoles('/admin/data-warga'),
    icon: Users,
  },
  {
    // Data yang diajukan warga yang belum terdata (halaman publik).
    label: 'Pengajuan Data',
    route: '/admin/pengajuan-data',
    allowedRoles: getOperatorAllowedRoles('/admin/pengajuan-data'),
    icon: UserPlus,
  },
  {
    label: 'Data Usaha Warga',
    route: '/admin/data-usaha',
    allowedRoles: getOperatorAllowedRoles('/admin/data-usaha'),
    icon: Store,
  },
  {
    label: 'Data CPMI',
    route: '/admin/data-cpmi',
    allowedRoles: getOperatorAllowedRoles('/admin/data-cpmi'),
    icon: Plane,
  },
  ...areaItems('Manajemen Akun', '/manajemen-akun', UserCog),
  {
    label: 'Kelola Wilayah',
    route: '/admin/kelola-wilayah',
    allowedRoles: getOperatorAllowedRoles('/admin/kelola-wilayah'),
    icon: MapPinned,
  },
  {
    label: 'Katalog Pekerjaan',
    route: '/admin/kelola-pekerjaan',
    allowedRoles: getOperatorAllowedRoles('/admin/kelola-pekerjaan'),
    icon: BriefcaseBusiness,
  },
  {
    label: 'Katalog Disabilitas & Penyakit',
    route: '/admin/kelola-disabilitas-penyakit',
    allowedRoles: getOperatorAllowedRoles('/admin/kelola-disabilitas-penyakit'),
    icon: Accessibility,
  },
  {
    // Kelola akun, aktivasi akun, dan request ganti foto profil (?bagian=).
    label: 'Manajemen Akun',
    route: '/admin/manajemen-user',
    allowedRoles: getOperatorAllowedRoles('/admin/manajemen-user'),
    icon: UserCog,
  },
  {
    label: 'Pengajuan Reset',
    route: '/admin/pengajuan-reset',
    allowedRoles: getOperatorAllowedRoles('/admin/pengajuan-reset'),
    icon: RotateCcw,
  },
  {
    label: 'Pejabat Desa',
    route: '/admin/pejabat-desa',
    allowedRoles: getOperatorAllowedRoles('/admin/pejabat-desa'),
    icon: UserRoundCog,
  },
  {
    label: 'Profil Desa',
    route: '/admin/kelola-profil-desa',
    allowedRoles: getOperatorAllowedRoles('/admin/kelola-profil-desa'),
    icon: Building2,
  },
  {
    label: 'Kelola Berita',
    route: '/admin/kelola-berita',
    allowedRoles: getOperatorAllowedRoles('/admin/kelola-berita'),
    icon: Newspaper,
  },
  {
    label: 'Peraturan Desa',
    route: '/admin/kelola-peraturan',
    allowedRoles: getOperatorAllowedRoles('/admin/kelola-peraturan'),
    icon: ScrollText,
  },
  {
    label: 'Pengumuman',
    route: '/admin/pengumuman',
    allowedRoles: getOperatorAllowedRoles('/admin/pengumuman'),
    icon: Megaphone,
  },
  {
    label: 'Halaman Informasi',
    route: '/admin/halaman-informasi',
    allowedRoles: getOperatorAllowedRoles('/admin/halaman-informasi'),
    icon: BookOpenText,
  },
  {
    label: 'Pengaturan Batas Waktu',
    route: '/admin/pengaturan-persetujuan',
    allowedRoles: getOperatorAllowedRoles('/admin/pengaturan-persetujuan'),
    icon: Settings,
  },
  {
    label: 'Alur & Jenis Surat',
    route: '/admin/alur-persetujuan',
    allowedRoles: getOperatorAllowedRoles('/admin/alur-persetujuan'),
    icon: Workflow,
  },
  {
    label: 'Log Aktivitas',
    route: '/admin/log-aktivitas',
    allowedRoles: getOperatorAllowedRoles('/admin/log-aktivitas'),
    icon: History,
  },
  {
    label: 'Pelanggan Notifikasi',
    route: '/admin/pelanggan-notifikasi',
    allowedRoles: getOperatorAllowedRoles('/admin/pelanggan-notifikasi'),
    icon: BellRing,
  },
  {
    label: 'Integrasi',
    route: '/admin/integrasi',
    allowedRoles: getOperatorAllowedRoles('/admin/integrasi'),
    icon: Plug,
  },
  {
    label: 'Organisasi BPD',
    route: '/admin/organisasi/bpd',
    allowedRoles: getOperatorAllowedRoles('/admin/organisasi/bpd'),
    icon: Network,
  },
  {
    label: 'LPM / Karang Taruna / PKK',
    route: '/admin/organisasi/lembaga',
    allowedRoles: getOperatorAllowedRoles('/admin/organisasi/lembaga'),
    icon: Network,
  },
]

export function OperatorDesaLayout({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { user } = useAuth()

  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const { handleLogout, isLoggingOut } = useLogoutToBeranda()

  const notificationState = useNotifications()
  const { unreadCount, reload } = notificationState

  const sidebar = useSidebarState(location.pathname)
  const ToggleIcon = sidebar.isRail ? PanelLeftOpen : PanelLeftClose

  const layoutClassName = [
    'sid-operator-layout',
    sidebar.isRail && 'is-rail',
    sidebar.isMobileOpen && 'is-mobile-open',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <WilayahMasterProvider>
      <div className={layoutClassName}>
        {/* =================================================
            SIDEBAR
            ================================================= */}

        <aside className="sid-operator-sidebar bd-theme">
          {/* BRAND */}

          <div className="sid-operator-sidebar-brand">
            <BerandaBrand
              header={getBerandaContent().header}
              subtitle={`Admin ${STAF_APP_LABEL}`}
              className="sid-operator-brand"
            />
          </div>

          {/* MENU */}

          <nav className="sid-operator-sidebar-nav">
            {MENU_ITEMS.filter((item) => canOpenOperatorRoute(user, item.route)).map((item) => {
              const isActive = location.pathname === item.route

              const Icon = item.icon

              return (
                <Link
                  key={item.route}
                  to={item.route}
                  title={item.label}
                  className={`sid-operator-menu-item ${isActive ? 'active' : ''}`}
                >
                  <Icon size={18} />

                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>

          {/* SIDEBAR FOOTER */}

          <div className="sid-operator-sidebar-footer">
            {/* Kembali ke situs publik desa (beranda, berita, profil). */}
            <Link to={HAL_BERANDA} title="Situs Desa" className="sid-operator-sidebar-action">
              <Globe size={16} />
              <span>Situs Desa</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              disabled={isLoggingOut}
              title="Keluar"
              className="sid-operator-sidebar-action logout"
            >
              <LogOut size={16} />
              <span>{isLoggingOut ? 'Keluar…' : 'Keluar'}</span>
            </button>
          </div>
        </aside>

        {sidebar.isMobileOpen && (
          <div
            className="sid-operator-sidebar-backdrop"
            aria-hidden="true"
            onClick={sidebar.closeMobile}
          />
        )}

        {/* =================================================
            MAIN AREA
            ================================================= */}

        <div className="sid-operator-main">
          {/* =================================================
              TOPBAR
              ================================================= */}

          <header className="sid-operator-topbar bd-theme">
            <button
              type="button"
              onClick={sidebar.toggle}
              className="sid-operator-sidebar-toggle"
              aria-label={sidebar.isRail ? 'Perluas menu' : 'Ciutkan menu'}
              aria-expanded={!sidebar.isRail}
              title={sidebar.isRail ? 'Perluas menu' : 'Ciutkan menu'}
            >
              <ToggleIcon size={20} />
            </button>

            <div className="sid-operator-topbar-spacer" />

            {/* TOPBAR RIGHT */}

            <div className="sid-operator-topbar-right">
              {/* NOTIFICATION */}

              <button
                type="button"
                onClick={() => {
                  const opening = !notifOpen
                  setNotifOpen(opening)
                  if (opening) void reload()
                }}
                className="sid-operator-notification-btn"
                title="Notifikasi"
              >
                <Bell size={18} />

                {unreadCount > 0 && (
                  <span className="sid-operator-notification-badge">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {/* PROFILE */}

              <div className="sid-operator-profile-menu">
                <button
                  type="button"
                  className="sid-operator-profile"
                  title="Akun"
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  onClick={() => setProfileOpen((current) => !current)}
                >
                  <div className="sid-operator-profile-info">
                    <p className="sid-operator-profile-name">{user?.name ?? 'Bapak/Ibu'}</p>

                    <p className="sid-operator-profile-role">
                      {user?.role_label ?? 'Operator Desa'}
                    </p>
                  </div>

                  <UserAvatar user={user} className="sid-operator-profile-avatar" />
                </button>

                {profileOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setProfileOpen(false)} />

                    <div className="sid-dropdown" role="menu">
                      <Link
                        to="/admin/profil"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="sid-dropdown-item"
                      >
                        <UserCircle size={18} />
                        <span>Profil Saya</span>
                      </Link>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        disabled={isLoggingOut}
                        className="sid-dropdown-item sid-dropdown-item-danger"
                      >
                        <LogOut size={18} />
                        <span>{isLoggingOut ? 'Keluar…' : 'Keluar'}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* NOTIFICATION POPOVER */}

            <NotificationPopover
              open={notifOpen}
              onClose={() => setNotifOpen(false)}
              {...notificationState}
            />
          </header>

          {/* =================================================
              PAGE CONTENT
              ================================================= */}

          <main className="sid-operator-main-content">{children}</main>
        </div>
      </div>
    </WilayahMasterProvider>
  )
}
