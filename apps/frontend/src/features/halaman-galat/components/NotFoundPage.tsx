import { ArrowLeft, House, LayoutGrid } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '@/features/auth/contexts/AuthContext'
import { roleHomePath } from '@/features/auth/utils/letterLinks'
import { HAL_BERANDA } from '@/lib/constants/routes'
import { useCanGoBack } from '../hooks/useCanGoBack'
import { ErrorState, GalatAction } from './ErrorState'
import type { ErrorStateVariant } from './ErrorState'

/**
 * Route `*`: alamat yang tidak dikenal. Varian page di layout publik (header
 * dan footer desa tetap ada); varian panel untuk /admin/* yang tidak dikenal,
 * di dalam layout pejabat dengan tombol ke halaman Ringkasan perannya.
 */
export function NotFoundPage({ variant = 'page' }: { variant?: ErrorStateVariant }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const canGoBack = useCanGoBack()
  const official = variant === 'panel'

  return (
    <ErrorState
      kind="not-found"
      variant={variant}
      actions={
        <>
          {official ? (
            <GalatAction to={roleHomePath(user?.role)} icon={LayoutGrid}>
              Ke Ringkasan
            </GalatAction>
          ) : (
            <GalatAction to={HAL_BERANDA} icon={House}>
              Ke Beranda
            </GalatAction>
          )}
          {canGoBack && (
            <GalatAction
              tone="secondary"
              icon={official ? ArrowLeft : undefined}
              onClick={() => navigate(-1)}
            >
              {official ? 'Kembali' : 'Kembali ke halaman sebelumnya'}
            </GalatAction>
          )}
        </>
      }
    />
  )
}
