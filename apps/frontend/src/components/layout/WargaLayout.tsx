// ==========================================
// WargaLayout.tsx
// Header dan footer bergaya publik (AppHeader, SiteFooter).
// ==========================================

import { useState } from 'react'
import type { ReactNode } from 'react'
import { HelpCircle } from 'lucide-react'

import NotificationPopover from '@/features/notifikasi/components/NotificationPopover'
import HelpCenterModal from '@/features/warga-help/components/HelpCenterModal'
import useNotifications from '@/features/notifikasi/hooks/useNotifications'
import { AppHeader } from './AppHeader'
import { SiteFooter } from './SiteFooter'

const WARGA_MENU = [
  { label: 'Beranda', path: '/surat-saya' },
  { label: 'Ajukan Surat', path: '/jenis-surat' },
]

// restricted: akun yang belum diverifikasi hanya membuka notifikasi, jadi
// menu surat dan Profil Saya disembunyikan (AccountVerificationPage).
export function WargaLayout({
  children,
  restricted = false,
}: {
  children: ReactNode
  restricted?: boolean
}) {
  const [notifOpen, setNotifOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)

  const notificationState = useNotifications()
  const { unreadCount, reload } = notificationState

  return (
    <div
      className="min-h-screen relative flex flex-col"
      style={{
        background: 'var(--sid-surface-page)',
        color: 'var(--sid-text-primary)',
      }}
    >
      <AppHeader
        menuItems={restricted ? [] : WARGA_MENU}
        profilePath={restricted ? undefined : '/profil'}
        unreadCount={unreadCount}
        onNotificationClick={() => {
          const opening = !notifOpen
          setNotifOpen(opening)
          if (opening) void reload()
        }}
        onMenuOpen={() => setNotifOpen(false)}
        extraActions={[
          { label: 'Pusat Bantuan', icon: HelpCircle, onClick: () => setHelpOpen(true) },
        ]}
        popover={
          <NotificationPopover
            open={notifOpen}
            onClose={() => setNotifOpen(false)}
            {...notificationState}
          />
        }
      />

      <main className="relative grow">{children}</main>

      <SiteFooter />

      <HelpCenterModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  )
}
