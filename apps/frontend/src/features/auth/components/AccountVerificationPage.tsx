// ==========================================
// AccountVerificationPage.tsx
// Halaman tunggal akun warga yang belum diverifikasi petugas wilayah.
// Backend hanya membuka notifikasi untuk akun ini (403 account_unverified
// di endpoint lain), jadi semua halaman warga diganti halaman ini oleh
// ProtectedRoute sampai akun disetujui.
// ==========================================

import { useEffect, useRef, useState } from 'react'
import { Bell, Clock, Send, XCircle } from 'lucide-react'

import { WargaLayout } from '@/components/layout/WargaLayout'
import { useAuth } from '@/features/auth/contexts/AuthContext'
import { CameraCapture } from '@/features/auth/components/CameraCapture'
import { reapplyAccountRegistration } from '@/features/auth/api'
import useNotifications from '@/features/notifikasi/hooks/useNotifications'
import { notifyApiError } from '@/shared/lib/apiError'
import { notifySuccess } from '@/shared/lib/toast'
import type { AccountVerification } from '@/types'

function formatDate(value: string | null) {
  if (!value) return null

  return new Date(value).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function AccountVerificationPage({ verification }: { verification: AccountVerification }) {
  const { revalidateUser } = useAuth()
  const { notifications, unreadCount, loading, markAsRead } = useNotifications()

  // Keputusan petugas datang sebagai notifikasi: begitu ada notifikasi baru
  // (realtime atau polling jumlah belum dibaca), periksa ulang akun.
  const latestId = notifications[0]?.id ?? null
  const seen = useRef<{ latestId: string | null; unreadCount: number } | null>(null)

  useEffect(() => {
    const previous = seen.current
    seen.current = { latestId, unreadCount }

    if (previous && (previous.latestId !== latestId || previous.unreadCount !== unreadCount)) {
      void revalidateUser()
    }
  }, [latestId, unreadCount, revalidateUser])

  const rejected = verification.status === 'rejected'
  const remaining = verification.max_rejections - verification.rejection_count

  return (
    <WargaLayout restricted>
      <div className="sid-page sid-verification-page">
        <div className="sid-dashboard-header">
          <div>
            <h1 className="sid-page-title">
              {rejected ? 'Pendaftaran Akun Ditolak' : 'Akun Menunggu Verifikasi'}
            </h1>
            <p className="sid-page-description">
              Selama akun belum disetujui petugas wilayah, Anda hanya dapat membuka notifikasi.
              Pengajuan surat dan data pribadi terbuka setelah akun disetujui.
            </p>
          </div>
        </div>

        <section
          className={`sid-card sid-verification-status ${rejected ? 'is-rejected' : 'is-pending'}`}
          aria-live="polite"
        >
          <div className="sid-verification-status-icon" aria-hidden="true">
            {rejected ? <XCircle size={22} /> : <Clock size={22} />}
          </div>

          <div className="sid-verification-status-body">
            {rejected ? (
              <>
                <h2>Pendaftaran Anda ditolak</h2>
                {verification.notes && (
                  <p className="sid-verification-notes">
                    <strong>Catatan petugas:</strong> {verification.notes}
                  </p>
                )}
                <p>
                  Ambil foto wajah baru lalu ajukan ulang. Sisa kesempatan:{' '}
                  <strong>{remaining}</strong> dari {verification.max_rejections}. Setelah itu
                  aktivasi hanya dapat dilakukan di kantor desa.
                </p>
              </>
            ) : (
              <>
                <h2>Pendaftaran sedang diperiksa</h2>
                <p>
                  Petugas wilayah (RT, RW, Kepala Dusun, atau Staf desa) sedang memeriksa foto dan
                  data Anda. Hasilnya dikirim lewat notifikasi.
                </p>
                {verification.submitted_at && (
                  <p className="sid-verification-meta">
                    Diajukan {formatDate(verification.submitted_at)}
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {rejected && <ReapplyForm onDone={revalidateUser} />}

        <section className="sid-card sid-verification-notifications">
          <h2 className="sid-verification-section-title">
            <Bell size={16} aria-hidden="true" /> Notifikasi
          </h2>

          {loading && notifications.length === 0 ? (
            <p className="sid-verification-empty">Memuat notifikasi...</p>
          ) : notifications.length === 0 ? (
            <p className="sid-verification-empty">Belum ada notifikasi.</p>
          ) : (
            <ul className="sid-verification-notification-list">
              {notifications.slice(0, 10).map((notification) => (
                <li
                  key={notification.id ?? notification.created_at ?? notification.title}
                  className={notification.read ? '' : 'is-unread'}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (notification.id && !notification.read) void markAsRead(notification.id)
                    }}
                  >
                    <strong>{notification.title}</strong>
                    <span>{notification.message}</span>
                    {notification.time && <small>{notification.time}</small>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </WargaLayout>
  )
}

function ReapplyForm({ onDone }: { onDone: () => Promise<void> }) {
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async () => {
    if (!photo) {
      setError('Ambil foto wajah Anda dengan kamera.')
      return
    }

    setSubmitting(true)
    setError('')

    try {
      await reapplyAccountRegistration(photo)
      notifySuccess('Pengajuan ulang berhasil dikirim. Tunggu verifikasi petugas wilayah.')
      await onDone()
    } catch (requestError) {
      setError(notifyApiError(requestError, 'Pengajuan ulang gagal. Silakan coba lagi.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="sid-card sid-verification-reapply">
      <h2 className="sid-verification-section-title">Ajukan Ulang</h2>

      <CameraCapture
        photo={photo}
        onChange={(value) => {
          setPhoto(value)
          setError('')
        }}
      />

      {error && (
        <p className="sid-login-field-error" role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className="sid-btn sid-btn-primary"
        onClick={submit}
        disabled={submitting}
      >
        <Send size={16} aria-hidden="true" />
        {submitting ? 'Mengirim...' : 'Ajukan Ulang'}
      </button>
    </section>
  )
}
