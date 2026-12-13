import type { ReactNode } from 'react'
import { useAuth } from '@/features/auth/contexts/AuthContext'
import { AccessDeniedPanel } from '@/features/halaman-galat/components/AccessDeniedPanel'
import { canOpenOperatorRoute } from '@/features/operator-desa/constants/roleNavigation'
import { STAF_APP_LABEL } from '@/lib/constants/app'

export const DATA_CPMI_ROUTE = '/admin/data-cpmi'

/**
 * Hak akses dari backend (can_view_migrant_workers): RT/RW/Kadus tanpa
 * wilayah jabatan tidak melihat menunya. Bila halaman tetap dibuka (tautan
 * lama atau alamat diketik), tampil halaman 403 yang menjelaskan syaratnya.
 */
export function MigrantWorkerAccessGate({ children }: { children: ReactNode }) {
  const { user } = useAuth()

  if (!canOpenOperatorRoute(user, DATA_CPMI_ROUTE)) {
    return (
      <AccessDeniedPanel
        description={`Data CPMI hanya bisa dibuka bila akun Anda sudah memiliki wilayah jabatan. Bila menurut Anda ini keliru, hubungi ${STAF_APP_LABEL} untuk memeriksa jabatan akun Anda.`}
      />
    )
  }

  return children
}
