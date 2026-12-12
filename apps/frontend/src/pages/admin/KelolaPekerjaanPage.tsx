import { Pencil, Plus, Power, Search, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { SiteFooter } from '@/components/layout/SiteFooter'
import {
  createOccupation,
  deleteOccupation,
  getOccupations,
  updateOccupation,
} from '@/features/pekerjaan/api'
import { PageLoader } from '@/components/ui/PageLoader'
import { RefreshButton } from '@/components/ui/RefreshButton'
import { StatusPill } from '@/components/ui/StatusPill'
import { confirmDialog } from '@/shared/lib/dialog'
import { useConfirmDiscard } from '@/shared/hooks/useConfirmDiscard'
import { isFormDirty } from '@/shared/lib/isFormDirty'
import { notifySuccess } from '@/shared/lib/toast'
import { getApiErrorMessage, notifyApiError } from '@/shared/lib/apiError'
import type { FormEvent } from 'react'
import type { Occupation } from '@/types'

// sort_order kosong (pekerjaan baru) = masuk paling akhir.
type OccupationPayload = { name: string; sort_order?: number }

type OccupationFormModalProps = {
  item: Occupation | null
  processing: boolean
  error: string
  onClose: () => void
  // true bila tersimpan; modal lalu ditutup.
  onSubmit: (payload: OccupationPayload) => Promise<boolean>
}

function OccupationFormModal({
  item,
  processing,
  error,
  onClose,
  onSubmit,
}: OccupationFormModalProps) {
  const isEdit = Boolean(item?.id)
  const [initialForm] = useState<{ name: string; sort_order: number | string }>(() => ({
    name: item?.name ?? '',
    sort_order: item?.sort_order ?? '',
  }))
  const [form, setForm] = useState(initialForm)
  const requestClose = useConfirmDiscard(isFormDirty(form, initialForm), {
    disabled: processing,
    escapeClose: onClose,
  })

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const success = await onSubmit({
      name: form.name.trim(),
      ...(form.sort_order === '' ? {} : { sort_order: Number(form.sort_order) || 0 }),
    })

    if (success) {
      notifySuccess(`Pekerjaan berhasil ${isEdit ? 'diperbarui' : 'ditambahkan'}.`)
      onClose()
    }
  }

  return (
    <div
      className="sid-wilayah-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose(onClose)
      }}
    >
      <div className="sid-wilayah-modal">
        <div className="sid-wilayah-modal-header">
          <div>
            <span className="sid-wilayah-modal-eyebrow">Katalog Pekerjaan</span>
            <h2>{isEdit ? 'Edit' : 'Tambah'} Pekerjaan</h2>
          </div>

          <button
            type="button"
            onClick={() => requestClose(onClose)}
            className="sid-wilayah-modal-close"
            aria-label="Tutup"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="sid-wilayah-form-group">
            <label htmlFor="pekerjaan-name">Nama Pekerjaan</label>
            <input
              id="pekerjaan-name"
              type="text"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Contoh: Petani"
              maxLength={100}
              required
            />
          </div>

          <div className="sid-wilayah-form-group">
            <label htmlFor="pekerjaan-sort-order">Urutan Tampil</label>
            <input
              id="pekerjaan-sort-order"
              type="number"
              min={0}
              value={form.sort_order}
              placeholder={isEdit ? undefined : 'Kosongkan untuk urutan terakhir'}
              onChange={(event) =>
                setForm((current) => ({ ...current, sort_order: event.target.value }))
              }
            />
            <p className="sid-wilayah-form-help">
              Bila nomor urut sudah dipakai pekerjaan lain, posisinya ditukar.
            </p>
          </div>

          {error && <div className="sid-wilayah-form-error">{error}</div>}

          <div className="sid-wilayah-modal-footer">
            <button
              type="button"
              onClick={() => requestClose(onClose)}
              className="sid-wilayah-btn sid-wilayah-btn-secondary"
            >
              Batal
            </button>

            <button
              type="submit"
              className="sid-wilayah-btn sid-wilayah-btn-primary"
              disabled={processing}
            >
              {processing ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function KelolaPekerjaanPage() {
  const [occupations, setOccupations] = useState<Occupation[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState<{ open: boolean; item: Occupation | null }>({
    open: false,
    item: null,
  })

  const load = useCallback(async () => {
    try {
      const response = await getOccupations({ includeInactive: true })

      setOccupations(response.data?.data ?? [])
      setError('')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Gagal memuat katalog pekerjaan.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // Muat awal menyinkronkan state dengan data backend.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const data = useMemo(() => {
    const keyword = search.trim().toLowerCase()

    if (!keyword) return occupations

    return occupations.filter((item) => item.name.toLowerCase().includes(keyword))
  }, [occupations, search])

  const closeModal = () => {
    setModal({ open: false, item: null })
    setFormError('')
  }

  const handleSubmit = async (payload: OccupationPayload) => {
    setProcessing(true)
    setFormError('')

    try {
      if (modal.item) {
        await updateOccupation(modal.item.id, payload)
      } else {
        await createOccupation(payload)
      }

      await load()

      return true
    } catch (requestError) {
      setFormError(notifyApiError(requestError, 'Gagal menyimpan pekerjaan.'))

      return false
    } finally {
      setProcessing(false)
    }
  }

  const handleToggle = async (item: Occupation) => {
    const confirmed = await confirmDialog(
      item.is_active
        ? {
            title: `Nonaktifkan pekerjaan "${item.name}"?`,
            message:
              'Pekerjaan tidak dapat dipilih lagi pada data warga. Data warga yang sudah memakainya tidak berubah.',
            confirmLabel: 'Nonaktifkan',
          }
        : {
            title: `Aktifkan pekerjaan "${item.name}"?`,
            message: 'Pekerjaan dapat dipilih kembali pada data warga.',
            confirmLabel: 'Aktifkan',
            tone: 'primary',
          },
    )

    if (!confirmed) return

    setProcessing(true)
    setError('')

    try {
      await updateOccupation(item.id, { is_active: !item.is_active })
      await load()
      notifySuccess(
        `Pekerjaan "${item.name}" berhasil ${item.is_active ? 'dinonaktifkan' : 'diaktifkan'}.`,
      )
    } catch (requestError) {
      setError(notifyApiError(requestError, 'Gagal mengubah status pekerjaan.'))
    } finally {
      setProcessing(false)
    }
  }

  const handleDelete = async (item: Occupation) => {
    if (
      !(await confirmDialog({
        title: `Hapus pekerjaan "${item.name}"?`,
        message: 'Tindakan ini tidak dapat dibatalkan.',
        confirmLabel: 'Hapus',
      }))
    )
      return

    setProcessing(true)

    try {
      await deleteOccupation(item.id)
      await load()
      notifySuccess(`Pekerjaan "${item.name}" berhasil dihapus.`)
    } catch (requestError) {
      // 409: pekerjaan masih dipakai warga; pesan backend menyarankan nonaktifkan.
      setError(notifyApiError(requestError, 'Gagal menghapus pekerjaan.'))
    } finally {
      setProcessing(false)
    }
  }

  if (loading) {
    return (
      <div className="sid-kelola-wilayah-page">
        <div className="sid-kelola-wilayah-content">
          <PageLoader label="Memuat katalog pekerjaan..." />
        </div>

        <SiteFooter />
      </div>
    )
  }

  return (
    <div className="sid-kelola-wilayah-page">
      <div className="sid-kelola-wilayah-content">
        <div className="sid-kelola-wilayah-header">
          <div>
            <h1>Katalog Pekerjaan</h1>

            <p>Kelola daftar pekerjaan yang dapat dipilih pada data warga.</p>
          </div>

          <div className="sid-kelola-wilayah-header-actions">
            <RefreshButton onRefresh={() => load()} disabled={processing} />

            <button
              type="button"
              onClick={() => setModal({ open: true, item: null })}
              className="sid-wilayah-btn sid-wilayah-btn-primary"
            >
              <Plus size={16} />
              Tambah Pekerjaan
            </button>
          </div>
        </div>

        {error && (
          <div className="sid-kelola-wilayah-error" role="alert">
            {error}
          </div>
        )}

        <div className="sid-wilayah-table-card">
          <div className="sid-wilayah-table-toolbar">
            <div>
              <h3>Daftar Pekerjaan</h3>
              <p>Pekerjaan yang masih dipakai warga tidak dapat dihapus; nonaktifkan saja.</p>
            </div>

            <div className="sid-wilayah-search">
              <Search size={16} />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari pekerjaan..."
              />
            </div>
          </div>

          <div className="sid-wilayah-table-wrap">
            <table className="sid-wilayah-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Nama Pekerjaan</th>
                  <th>Urutan</th>
                  <th>Dipakai Warga</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>

              <tbody>
                {data.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <div className="sid-wilayah-empty">Belum ada data pekerjaan.</div>
                    </td>
                  </tr>
                ) : (
                  data.map((item, index) => (
                    <tr key={item.id}>
                      <td className="center">{index + 1}</td>
                      <td className="sid-wilayah-name center">{item.name}</td>
                      <td className="center">{item.sort_order ?? 0}</td>
                      <td className="center">{item.citizens_count ?? '-'}</td>
                      <td className="center">
                        <StatusPill active={item.is_active}>
                          {item.is_active ? 'Aktif' : 'Nonaktif'}
                        </StatusPill>
                      </td>
                      <td className="center">
                        <div className="sid-wilayah-actions">
                          <button
                            type="button"
                            onClick={() => setModal({ open: true, item })}
                            className="sid-wilayah-action sid-wilayah-action-edit"
                            title="Edit Pekerjaan"
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggle(item)}
                            className="sid-wilayah-action sid-wilayah-action-toggle"
                            title={item.is_active ? 'Nonaktifkan Pekerjaan' : 'Aktifkan Pekerjaan'}
                            aria-label={`${item.is_active ? 'Nonaktifkan' : 'Aktifkan'} ${item.name}`}
                            disabled={processing}
                          >
                            <Power size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDelete(item)}
                            className="sid-wilayah-action sid-wilayah-action-delete"
                            title="Hapus Pekerjaan"
                            disabled={processing}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <SiteFooter />

      {modal.open && (
        <OccupationFormModal
          key={modal.item?.id ?? 'new'}
          item={modal.item}
          processing={processing}
          error={formError}
          onClose={closeModal}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  )
}
