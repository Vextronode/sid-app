import api from '@/lib/api'
import type { AccountVerification } from '@/types'

// Ajukan ulang pendaftaran akun setelah ditolak: cukup foto wajah baru.
export const reapplyAccountRegistration = (photo: Blob) => {
  const body = new FormData()
  body.append('photo', photo, 'wajah.jpg')

  return api.post<{ message: string; data: AccountVerification | null }>(
    '/api/account-registration/reapply',
    body,
  )
}
