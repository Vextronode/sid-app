import { Pencil, Plus, Power, Search, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { SiteFooter } from '@/components/layout/SiteFooter'
import {
  HEALTH_CONDITION_CATEGORIES,
  createHealthCondition,
  deleteHealthCondition,
  getHealthConditions,
  healthConditionCategoryLabel,
  updateHealthCondition,
} from '@/features/disabilitas-penyakit/api'
import { PageLoader } from '@/components/ui/PageLoader'
import { RefreshButton } from '@/components/ui/RefreshButton'
import { StatusPill } from '@/components/ui/StatusPill'
import { confirmDialog } from '@/shared/lib/dialog'
import { useConfirmDiscard } from '@/shared/hooks/useConfirmDiscard'
import { isFormDirty } from '@/shared/lib/isFormDirty'
import { notifySuccess } from '@/shared/lib/toast'
import { getApiErrorMessage, notifyApiError } from '@/shared/lib/apiError'
import type { FormEvent } from 'react'
import type { HealthCondition, HealthConditionCategory } from '@/types'

// sort_order kosong (item baru) = masuk paling akhir.
type HealthConditionPayload = {
  category: HealthConditionCategory
  name: string
  sort_order?: number
}

type FormModalProps = {
  item: HealthCondition | null
  processing: boolean
  error: string
  onClose: () => void
  // true bila tersimpan; modal lalu ditutup.
  onSubmit: (payload: HealthConditionPayload) => Promise<boolean>
}

function HealthConditionFormModal({ item, processing, error, onClose, onSubmit }: FormModalProps) {
  const isEdit = Boolean(item?.id)
  const [initialForm] = useState<{
    category: HealthConditionCategory
    name: string
    sort_order: number | string
  }>(() => ({
    category: item?.category ?? 'disabilitas',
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
      category: form.category,
      name: form.name.trim(),
      ...(form.sort_order === '' ? {} : { sort_order: Number(form.sort_order) || 0 }),
    })

    if (success) {
      notifySuccess(`Data berhasil ${isEdit ? 'diperbarui' : 'ditambahkan'}.`)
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
            <span className="sid-wilayah-modal-eyebrow">Katalog Disabilitas &amp; Penyakit</span>
            <h2>{isEdit ? 'Edit' : 'Tambah'} Disabilitas/Penyakit</h2>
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
            <label htmlFor="kondisi-category">Kategori</label>
            <select
              id="kondisi-category"
              value={form.category}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  category: event.target.value as HealthConditionCategory,
                }))
              }
            >
              {HEALTH_CONDITION_CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sid-wilayah-form-group">
            <label htmlFor="kondisi-name">Nama</label>
            <input
              id="kondisi-name"
              type="text"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder={
                form.category === 'disabilitas' ? 'Contoh: Disabilitas Fisik' : 'Contoh: Hipertensi'
              }
              maxLength={100}
              required
            />
          </div>

          <div className="sid-wilayah-form-group">
            <label htmlFor="kondisi-sort-order">Urutan Tampil</label>
            <input
              id="kondisi-sort-order"
              type="number"
              min={0}
              value={form.sort_order}
              placeholder={isEdit ? undefined : 'Kosongkan untuk urutan terakhir'}
              onChange={(event) =>
                setForm((current) => ({ ...current, sort_order: event.target.value }))
              }
            />
            <p className="sid-wilayah-form-help">Urutan berlaku di dalam kategorinya.</p>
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

export default function KelolaDisabilitasPenyakitPage() {
  const [conditions, setConditions] = useState<HealthCondition[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<HealthConditionCategory | ''>('')
  const [modal, setModal] = useState<{ open: boolean; item: HealthCondition | null }>({
    open: false,
    item: null,
  })

  const load = useCallback(async () => {
    try {
      const response = await getHealthConditions({ includeInactive: true })

      setConditions(response.data?.data ?? [])
      setError('')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Gagal memuat katalog disabilitas & penyakit.'))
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

    return conditions.filter(
      (item) =>
        (!category || item.category === category) &&
        (!keyword || item.name.toLowerCase().includes(keyword)),
    )
  }, [conditions, search, category])

  const closeModal = () => {
    setModal({ open: false, item: null })
    setFormError('')
  }

  const handleSubmit = async (payload: HealthConditionPayload) => {
    setProcessing(true)
    setFormError('')

    try {
      if (modal.item) {
        await updateHealthCondition(modal.item.id, payload)
      } else {
        await createHealthCondition(payload)
      }

      await load()

      return true
    } catch (requestError) {
      setFormError(notifyApiError(requestError, 'Gagal menyimpan data.'))

      return false
    } finally {
      setProcessing(false)
    }
  }

  const handleToggle = async (item: HealthCondition) => {
    const confirmed = await confirmDialog(
      item.is_active
        ? {
            title: `Nonaktifkan "${item.name}"?`,
            message:
              'Pilihan ini tidak dapat dipilih lagi pada data warga. Data warga yang sudah memakainya tidak berubah.',
            confirmLabel: 'Nonaktifkan',
          }
        : {
            title: `Aktifkan "${item.name}"?`,
            message: 'Pilihan ini dapat dipilih kembali pada data warga.',
            confirmLabel: 'Aktifkan',
            tone: 'primary',
          },
    )

    if (!confirmed) return

    setProcessing(true)
    setError('')

    try {
      await updateHealthCondition(item.id, { is_active: !item.is_active })
      await load()
      notifySuccess(`"${item.name}" berhasil ${item.is_active ? 'dinonaktifkan' : 'diaktifkan'}.`)
    } catch (requestError) {
      setError(notifyApiError(requestError, 'Gagal mengubah status.'))
    } finally {
      setProcessing(false)
    }
  }

  const handleDelete = async (item: HealthCondition) => {
    if (
      !(await confirmDialog({
        title: `Hapus "${item.name}"?`,
        message: 'Tindakan ini tidak dapat dibatalkan.',
        confirmLabel: 'Hapus',
      }))
    )
      return

    setProcessing(true)

    try {
      await deleteHealthCondition(item.id)
      await load()
      notifySuccess(`"${item.name}" berhasil dihapus.`)
    } catch (requestError) {
      // 409: masih dipakai warga; pesan backend menyarankan nonaktifkan.
      setError(notifyApiError(requestError, 'Gagal menghapus data.'))
    } finally {
      setProcessing(false)
    }
  }

  if (loading) {
    return (
      <div className="sid-kelola-wilayah-page">
        <div className="sid-kelola-wilayah-content">
          <PageLoader label="Memuat katalog disabilitas & penyakit..." />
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
            <h1>Katalog Disabilitas &amp; Penyakit</h1>

            <p>Kelola daftar disabilitas dan penyakit yang dapat dipilih pada data warga.</p>
          </div>

          <div className="sid-kelola-wilayah-header-actions">
            <RefreshButton onRefresh={() => load()} disabled={processing} />

            <button
              type="button"
              onClick={() => setModal({ open: true, item: null })}
              className="sid-wilayah-btn sid-wilayah-btn-primary"
            >
              <Plus size={16} />
              Tambah Data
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
              <h3>Daftar Disabilitas &amp; Penyakit</h3>
              <p>Data yang masih dipakai warga tidak dapat dihapus; nonaktifkan saja.</p>
            </div>

            <div className="sid-wilayah-toolbar-controls">
              <select
                aria-label="Kategori"
                className="sid-wilayah-filter"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as HealthConditionCategory | '')
                }
              >
                <option value="">Semua kategori</option>
                {HEALTH_CONDITION_CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>

              <div className="sid-wilayah-search">
                <Search size={16} />
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari disabilitas/penyakit..."
                />
              </div>
            </div>
          </div>

          <div className="sid-wilayah-table-wrap">
            <table className="sid-wilayah-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Kategori</th>
                  <th>Nama</th>
                  <th>Urutan</th>
                  <th>Dipakai Warga</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>

              <tbody>
                {data.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="sid-wilayah-empty">Belum ada data disabilitas/penyakit.</div>
                    </td>
                  </tr>
                ) : (
                  data.map((item, index) => (
                    <tr key={item.id}>
                      <td className="center">{index + 1}</td>
                      <td className="center">{healthConditionCategoryLabel(item.category)}</td>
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
                            title="Edit"
                            aria-label={`Edit ${item.name}`}
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleToggle(item)}
                            className="sid-wilayah-action sid-wilayah-action-toggle"
                            title={item.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                            aria-label={`${item.is_active ? 'Nonaktifkan' : 'Aktifkan'} ${item.name}`}
                            disabled={processing}
                          >
                            <Power size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDelete(item)}
                            className="sid-wilayah-action sid-wilayah-action-delete"
                            title="Hapus"
                            aria-label={`Hapus ${item.name}`}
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
        <HealthConditionFormModal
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
