import { useEffect, useState } from 'react'
import { Clock, Save } from 'lucide-react'

import { getApprovalSettings, updateApprovalSetting } from '@/features/approval/api'

import {
  APPROVAL_SETTING_LABELS,
  APPROVAL_SETTING_ORDER,
} from '@/features/approval/constants/approvalSetting'

import { useAuth } from '@/features/auth/contexts/AuthContext'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { StatusPill } from '@/components/ui/StatusPill'
import { notifySuccess } from '@/shared/lib/toast'
import type { ApprovalSetting } from '@/features/approval/api'
import { getApiErrorMessage, notifyApiError } from '@/shared/lib/apiError'

// Jam batas & pengingat diketik sebagai teks sebelum disimpan.
type SettingRow = Omit<ApprovalSetting, 'deadline_hours' | 'reminder_hours'> & {
  deadline_hours: number | string
  reminder_hours: number | string
}

// Galat muat tampil di atas daftar (id null); galat simpan di baris tahapnya,
// dekat tombol Simpan yang ditekan.
type PageError = { id: number | null; message: string }

export default function ApprovalSettingPage() {
  const { user } = useAuth()

  const [settings, setSettings] = useState<SettingRow[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [error, setError] = useState<PageError | null>(null)

  useEffect(() => {
    const loadSettings = async () => {
      try {
        setLoading(true)
        setError(null)

        const response = await getApprovalSettings()

        setSettings(response.data?.data ?? [])
      } catch (err) {
        console.error('GET APPROVAL SETTINGS ERROR:', err)

        setError({
          id: null,
          message: getApiErrorMessage(err, 'Gagal memuat konfigurasi deadline approval.'),
        })
      } finally {
        setLoading(false)
      }
    }

    if (user?.role === 'staf_sid') {
      loadSettings()
    }
  }, [user?.role])

  const handleChange = (id: number, field: 'deadline_hours' | 'reminder_hours', value: string) => {
    setSettings((current) =>
      current.map((setting) =>
        setting.id === id
          ? {
              ...setting,
              [field]: value,
            }
          : setting,
      ),
    )
    setError(null)
  }

  const handleSave = async (setting: SettingRow) => {
    const deadlineHours = Number(setting.deadline_hours)
    const reminderHours = Number(setting.reminder_hours)

    const rowError = (message: string) => setError({ id: setting.id, message })

    if (!Number.isInteger(deadlineHours) || deadlineHours < 1) {
      rowError('Batas waktu harus berupa bilangan bulat minimal 1 jam.')
      return
    }

    if (!Number.isInteger(reminderHours) || reminderHours < 0) {
      rowError('Pengingat harus berupa bilangan bulat minimal 0 jam.')
      return
    }

    if (reminderHours >= deadlineHours) {
      rowError('Pengingat harus lebih kecil dari batas waktu.')
      return
    }

    try {
      setSavingId(setting.id)
      setError(null)

      const response = await updateApprovalSetting(setting.id, {
        deadline_hours: deadlineHours,
        reminder_hours: reminderHours,
      })

      const updatedSetting = response.data?.data ?? response.data

      setSettings((current) =>
        current.map((item) =>
          item.id === setting.id
            ? {
                ...item,
                ...updatedSetting,
              }
            : item,
        ),
      )

      notifySuccess(
        `Konfigurasi ${APPROVAL_SETTING_LABELS[setting.approval_level]} berhasil disimpan.`,
      )
    } catch (err) {
      console.error('UPDATE APPROVAL SETTING ERROR:', err)

      rowError(notifyApiError(err, 'Gagal menyimpan konfigurasi deadline approval.'))
    } finally {
      setSavingId(null)
    }
  }

  const orderedSettings = APPROVAL_SETTING_ORDER.map((level) =>
    settings.find((setting) => setting.approval_level === level),
  ).filter((setting): setting is SettingRow => Boolean(setting))

  if (user?.role !== 'staf_sid') {
    return null
  }

  // Satu tata letak untuk semua layar (dulu sid-desktop-page, kosong di ponsel).
  return (
    <div>
      <div className="sid-page">
        <div className="mb-6">
          <h1 className="sid-page-title">Pengaturan Batas Waktu Persetujuan</h1>

          <p className="sid-page-description">
            Atur batas waktu proses dan waktu pengingat untuk setiap tahap persetujuan surat.
            Pengingat dikirim sekali ke pejabat yang memproses saat sisa waktu tinggal sejumlah jam
            pengingat (0 = tepat saat batas waktu habis).
          </p>
        </div>

        {error?.id === null && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error.message}
          </div>
        )}

        <div className="sid-card overflow-hidden">
          <div className="border-b border-[var(--sid-border)] px-5 py-4">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-lg"
                style={{
                  background: 'var(--sid-status-progress-bg)',
                  color: 'var(--sid-status-progress-text)',
                }}
              >
                <Clock size={19} />
              </div>

              <div>
                <h2 className="font-medium text-[var(--sid-text)]">Batas Waktu Persetujuan</h2>

                <p className="text-sm text-gray-500">Satuan waktu menggunakan jam.</p>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="px-5 py-10 text-center text-sm text-gray-500">
              Memuat konfigurasi...
            </div>
          ) : orderedSettings.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-gray-500">
              Konfigurasi approval belum tersedia.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sid-border)]">
              {orderedSettings.map((setting) => (
                // Ponsel: tahap + status, lalu batas + pengingat, lalu Simpan.
                // Desktop: satu baris dengan kolom tetap agar semua tahap sejajar.
                <div
                  key={setting.id}
                  className="grid grid-cols-2 items-end gap-4 px-5 py-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_6rem_8.5rem] md:gap-5"
                >
                  <div className="md:col-start-1 md:row-start-1">
                    <p className="mb-1.5 text-xs font-medium text-gray-600">Tahap Persetujuan</p>
                    <p className="text-sm font-medium text-[var(--sid-text)]">
                      {APPROVAL_SETTING_LABELS[setting.approval_level] ?? setting.approval_level}
                    </p>
                  </div>

                  <div className="justify-self-end text-right md:col-start-4 md:row-start-1 md:justify-self-start md:text-left">
                    <p className="mb-1.5 text-xs font-medium text-gray-600">Status</p>
                    <StatusPill active={setting.is_active}>
                      {setting.is_active ? 'Aktif' : 'Nonaktif'}
                    </StatusPill>
                  </div>

                  <label className="block md:col-start-2 md:row-start-1">
                    <span className="mb-1.5 block text-xs font-medium text-gray-600">
                      Batas waktu (jam)
                    </span>

                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={setting.deadline_hours}
                      onChange={(event) =>
                        handleChange(setting.id, 'deadline_hours', event.target.value)
                      }
                      className="sid-input w-full min-w-0"
                    />
                  </label>

                  <label className="block md:col-start-3 md:row-start-1">
                    <span className="mb-1.5 block text-xs font-medium text-gray-600">
                      Pengingat (jam sebelum batas)
                    </span>

                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={setting.reminder_hours}
                      onChange={(event) =>
                        handleChange(setting.id, 'reminder_hours', event.target.value)
                      }
                      className="sid-input w-full min-w-0"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => handleSave(setting)}
                    disabled={savingId === setting.id}
                    className="sid-button-primary col-span-2 inline-flex items-center justify-center gap-2 rounded-(--sid-radius-button) px-4 py-2 text-sm font-medium whitespace-nowrap disabled:opacity-60 md:col-span-1 md:col-start-5 md:row-start-1"
                  >
                    <Save size={16} />

                    {savingId === setting.id ? 'Menyimpan...' : 'Simpan'}
                  </button>

                  {error?.id === setting.id && (
                    <p
                      role="alert"
                      className="col-span-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 md:col-span-5"
                    >
                      {error.message}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <SiteFooter />
    </div>
  )
}
