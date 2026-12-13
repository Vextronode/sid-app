import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/features/auth/contexts/AuthContext'
import { roleHomePath } from '@/features/auth/utils/letterLinks'
import { canOpenOperatorRoute } from '@/features/operator-desa/constants/roleNavigation'

export const DATA_CPMI_ROUTE = '/admin/data-cpmi'

/**
 * Hak akses dari backend (can_view_migrant_workers): RT/RW/Kadus tanpa
 * wilayah jabatan dikembalikan ke halaman awalnya, sama seperti menunya yang
 * tidak tampil.
 */
export function MigrantWorkerAccessGate({ children }: { children: ReactNode }) {
  const { user } = useAuth()

  if (!canOpenOperatorRoute(user, DATA_CPMI_ROUTE)) {
    return <Navigate to={roleHomePath(user?.role)} replace />
  }

  return children
}
