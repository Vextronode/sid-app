import { ArrowLeft, LayoutGrid } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '@/features/auth/contexts/AuthContext'
import { roleHomePath } from '@/features/auth/utils/letterLinks'
import { useCanGoBack } from '../hooks/useCanGoBack'
import { ErrorState, GalatAction } from './ErrorState'

/**
 * 403 di dalam layout pejabat: menu yang perannya cocok tetapi syarat
 * aksesnya belum terpenuhi (mis. RT tanpa wilayah jabatan membuka Data
 * Usaha Warga lewat tautan lama). `description` menjelaskan syaratnya.
 */
export function AccessDeniedPanel({ description }: { description?: string }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const canGoBack = useCanGoBack()

  return (
    <ErrorState
      kind="forbidden"
      variant="panel"
      description={description}
      actions={
        <>
          <GalatAction to={roleHomePath(user?.role)} icon={LayoutGrid}>
            Ke Ringkasan
          </GalatAction>
          {canGoBack && (
            <GalatAction tone="secondary" icon={ArrowLeft} onClick={() => navigate(-1)}>
              Kembali
            </GalatAction>
          )}
        </>
      }
    />
  )
}
