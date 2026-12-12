import { Eye, Search, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { SiteFooter } from '@/components/layout/SiteFooter'
import { PageLoader } from '@/components/ui/PageLoader'
import { PageNumbers } from '@/components/ui/PageNumbers'
import { RefreshButton } from '@/components/ui/RefreshButton'
import { StatusPill } from '@/components/ui/StatusPill'
import type { StatusTone } from '@/components/ui/StatusPill'
import { SubmissionDetail } from '@/features/pengajuan-data/components/SubmissionDetail'
import { useRealtimeSignal } from '@/features/realtime/realtimeSignals'
import {
  approveCitizenDataSubmission,
  getCitizenDataSubmission,
  listCitizenDataSubmissions,
  rejectCitizenDataSubmission,
} from '@/features/pengajuan-data/api'
import type {
  CitizenDataSubmission,
  SubmissionPage,
  SubmissionStatus,
} from '@/features/pengajuan-data/api'
import { getApiErrorMessage, notifyApiError } from '@/shared/lib/apiError'
import { confirmDialog, promptDialog } from '@/shared/lib/dialog'
import { notifySuccess } from '@/shared/lib/toast'

import '@/styles/aktivasi-akun.css'

const STATUS: Record<SubmissionStatus, { tone: StatusTone; label: string }> = {
  pending: { tone: 'warning', label: 'Menunggu' },
  approved: { tone: 'active', label: 'Disetujui' },
  rejected: { tone: 'danger', label: 'Ditolak' },
}

const FILTERS: { value: SubmissionStatus | ''; label: string }[] = [
  { value: 'pending', label: 'Menunggu' },
  { value: 'approved', label: 'Disetujui' },
  { value: 'rejected', label: 'Ditolak' },
  { value: '', label: 'Semua' },
]

const EMPTY_META: SubmissionPage['meta'] = { current_page: 1, per_page: 10, total: 0, last_page: 1 }

function formatDateTime(value: string | null | undefined) {
  return value
    ? new Date(value).toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-'
}

/**
 * Pengajuan data penduduk dari warga yang belum terdata (halaman publik).
 * Staf SIDUTama dan Kasi Pemerintahan memeriksa data dan foto, lalu
 * menyetujui (KK dan warga dibuat di data induk) atau menolak dengan catatan.
 * ?pengajuan=<id> membuka rinciannya (tujuan klik notifikasi).
 */
export default function PengajuanDataPendudukPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [status, setStatus] = useState<SubmissionStatus | ''>('pending')
  // Kode pengajuan yang disebutkan warga (PD-XXXX-XXXX); dicari di semua status.
  const [codeInput, setCodeInput] = useState('')
  const [code, setCode] = useState('')
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<CitizenDataSubmission[]>([])
  const [meta, setMeta] = useState(EMPTY_META)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [detail, setDetail] = useState<CitizenDataSubmission | null>(null)
  // Rincian yang dijawab 404 (mis. tautan notifikasi lama ke pengajuan yang
  // sudah dihapus karena lewat masa simpan).
  const [missingId, setMissingId] = useState<number | null>(null)

  const openId = Number(searchParams.get('pengajuan')) || null
  // Rincian selalu dari endpoint rincian: daftar hanya berisi NIK/No KK/HP
  // tersamar, sedangkan pemeriksa perlu nilai utuh untuk dicocokkan dengan foto.
  const selected = detail?.id === openId ? detail : null
  const retentionDays = meta.retention_days ?? 0

  const load = useCallback(async () => {
    try {
      const response = await listCitizenDataSubmissions({
        status: status || undefined,
        code: code || undefined,
        page,
      })
      setItems(response.data.data ?? [])
      setMeta(response.data.meta ?? EMPTY_META)
      setError('')
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Gagal memuat pengajuan data penduduk.'))
    } finally {
      setLoading(false)
    }
  }, [status, code, page])

  // Rincian yang dibuka (dari daftar atau notifikasi). Setiap pemuatan
  // dicatat backend di Log Aktivitas (identity_viewed).
  const loadDetail = useCallback(async (id: number) => {
    try {
      const response = await getCitizenDataSubmission(id)
      setDetail(response.data.data)
    } catch (requestError) {
      if ((requestError as { response?: { status?: number } })?.response?.status === 404) {
        setMissingId(id)
      } else {
        setError(getApiErrorMessage(requestError, 'Pengajuan gagal dimuat.'))
      }
    }
  }, [])

  const inList = items.some((item) => item.id === openId)
  const detailId = detail?.id
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (openId && detailId !== openId) void loadDetail(openId)
  }, [openId, detailId, loadDetail])

  // Pengajuan yang terbuka diputuskan pemeriksa lain: status di daftar
  // berubah, rinciannya ikut disegarkan.
  const listedStatus = items.find((item) => item.id === openId)?.status
  const detailStatus = detail?.status
  useEffect(() => {
    if (detailId && listedStatus && detailStatus && listedStatus !== detailStatus) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void loadDetail(detailId)
    }
  }, [detailId, listedStatus, detailStatus, loadDetail])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  // Pengajuan baru masuk atau diputuskan pemeriksa lain: daftar (dan rincian
  // yang terbuka di luar halaman daftar) ikut diperbarui.
  useRealtimeSignal('citizen-data-submissions', () => {
    void load()
    if (openId && !inList) void loadDetail(openId)
  })

  const select = (id: number | null) => {
    const next = new URLSearchParams(searchParams)
    if (id) next.set('pengajuan', String(id))
    else next.delete('pengajuan')
    setSearchParams(next, { replace: true })
  }

  const run = async (action: () => Promise<{ data?: { message?: string } }>, fallback: string) => {
    setBusy(true)
    setError('')

    try {
      const response = await action()
      notifySuccess(response.data?.message ?? 'Pengajuan diproses.')
      // Sudah diputuskan: rincian ditutup, daftar disegarkan.
      select(null)
      await load()
    } catch (requestError) {
      setError(notifyApiError(requestError, fallback))
      // Mungkin sudah diproses petugas lain; segarkan daftar dan rinciannya.
      await load()
      if (openId) await loadDetail(openId)
    } finally {
      setBusy(false)
    }
  }

  const approve = async (item: CitizenDataSubmission) => {
    const confirmed = await confirmDialog({
      title: 'Setujui pengajuan data penduduk?',
      message: `${item.members.length} warga dimasukkan ke data induk penduduk${
        item.family_exists ? ' pada KK yang sudah ada' : ' beserta KK baru'
      }. Setelah itu warga dapat mendaftar akun sendiri.`,
      confirmLabel: 'Setujui',
      tone: 'primary',
    })

    if (confirmed) {
      await run(() => approveCitizenDataSubmission(item.id), 'Gagal menyetujui pengajuan.')
    }
  }

  const reject = async (item: CitizenDataSubmission) => {
    const notes = await promptDialog({
      title: 'Tolak pengajuan data penduduk?',
      message: 'Pengaju membaca catatan ini di halaman status pengajuannya.',
      label: 'Catatan untuk pengaju',
      minLength: 5,
      confirmLabel: 'Tolak Pengajuan',
    })

    if (notes !== null) {
      await run(() => rejectCitizenDataSubmission(item.id, notes), 'Gagal menolak pengajuan.')
    }
  }

  if (loading) {
    return (
      <div className="sid-kelola-wilayah-page">
        <div className="sid-kelola-wilayah-content">
          <PageLoader label="Memuat pengajuan data penduduk..." />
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
            <h1>Pengajuan Data Penduduk</h1>
            <p>
              Data yang diajukan warga yang belum terdata di desa. Periksa data dan foto KK/KTP,
              lalu setujui untuk memasukkannya ke data induk penduduk.
              {retentionDays > 0 &&
                ` Pengajuan yang sudah disetujui atau ditolak dihapus otomatis ${retentionDays} hari setelah diputuskan.`}
            </p>
          </div>
          <div className="sid-kelola-wilayah-header-actions">
            <RefreshButton onRefresh={() => load()} disabled={busy} />
          </div>
        </div>

        <div className="sid-data-review-toolbar">
          <div className="sid-data-review-filters" role="tablist" aria-label="Status pengajuan">
            {FILTERS.map((filter) => (
              <button
                key={filter.label}
                type="button"
                role="tab"
                aria-selected={status === filter.value}
                className={status === filter.value ? 'is-active' : ''}
                onClick={() => {
                  setStatus(filter.value)
                  setPage(1)
                }}
              >
                {filter.label}
              </button>
            ))}
          </div>

          {/* Cari kode yang disebutkan warga; di semua status. */}
          <form
            className="sid-data-review-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault()
              setCode(codeInput.trim())
              setStatus('')
              setPage(1)
            }}
          >
            <input
              value={codeInput}
              onChange={(event) => setCodeInput(event.target.value.toUpperCase())}
              placeholder="Cari kode PD-XXXX-XXXX"
              aria-label="Cari kode pengajuan"
            />
            <button type="submit" aria-label="Cari">
              <Search size={14} aria-hidden="true" />
            </button>
            {code && (
              <button
                type="button"
                aria-label="Hapus pencarian kode"
                onClick={() => {
                  setCode('')
                  setCodeInput('')
                  setPage(1)
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </form>
        </div>

        {error && (
          <div className="sid-kelola-wilayah-error" role="alert">
            {error}
          </div>
        )}

        {openId !== null && missingId === openId && (
          <div className="sid-kelola-wilayah-error" role="alert">
            Pengajuan ini tidak ditemukan.
            {retentionDays > 0 &&
              ` Pengajuan yang sudah diputuskan dihapus otomatis ${retentionDays} hari setelah diputuskan; keputusannya tetap tercatat di Log Aktivitas.`}
          </div>
        )}

        {selected && (
          <SubmissionDetail
            submission={selected}
            busy={busy}
            onApprove={() => void approve(selected)}
            onReject={() => void reject(selected)}
            onClose={() => select(null)}
          />
        )}

        <div className="sid-wilayah-table-card">
          <div className="sid-wilayah-table-wrap">
            <table className="sid-wilayah-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Pengaju</th>
                  <th>Jenis</th>
                  <th>Wilayah</th>
                  <th>Diajukan</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="sid-wilayah-empty">
                        {code ? `Tidak ada pengajuan dengan kode ${code}.` : 'Belum ada pengajuan.'}
                      </div>
                    </td>
                  </tr>
                ) : (
                  items.map((item, index) => {
                    const applicant = item.members.find((member) => member.is_applicant)
                    const itemStatus = STATUS[item.status]

                    return (
                      <tr key={item.id} className={item.id === openId ? 'is-selected' : ''}>
                        <td className="center">
                          {(meta.current_page - 1) * meta.per_page + index + 1}
                        </td>
                        <td>
                          <span className="sid-wilayah-name">{applicant?.name ?? '-'}</span>
                          <small className="sid-admin-cell-meta">
                            {[item.code, `KK ${item.no_kk_masked}`].filter(Boolean).join(' · ')}
                          </small>
                        </td>
                        <td className="center">
                          {item.scope === 'family'
                            ? `Satu KK (${item.members.length} orang)`
                            : 'Perorangan'}
                        </td>
                        <td className="center">
                          {[
                            item.area.rt && `RT ${item.area.rt}`,
                            item.area.rw && `RW ${item.area.rw}`,
                          ]
                            .filter(Boolean)
                            .join(' · ') || '-'}
                        </td>
                        <td className="center">{formatDateTime(item.created_at)}</td>
                        <td className="center">
                          <StatusPill tone={itemStatus.tone}>{itemStatus.label}</StatusPill>
                        </td>
                        <td className="center">
                          <div className="sid-wilayah-actions">
                            <button
                              type="button"
                              className="sid-wilayah-action sid-wilayah-action-edit"
                              onClick={() => select(item.id)}
                              title="Lihat rincian"
                              aria-label={`Lihat rincian pengajuan ${applicant?.name ?? item.id}`}
                            >
                              <Eye size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {meta.last_page > 1 && (
            <div className="sid-operator-pagination">
              <div className="sid-pagination-meta">
                <p>{meta.total} pengajuan</p>
              </div>
              <div>
                <button
                  type="button"
                  disabled={meta.current_page <= 1}
                  onClick={() => setPage(meta.current_page - 1)}
                >
                  Sebelumnya
                </button>
                <PageNumbers
                  currentPage={meta.current_page}
                  totalPages={Math.max(1, meta.last_page)}
                  onChange={setPage}
                />
                <button
                  type="button"
                  disabled={meta.current_page >= meta.last_page}
                  onClick={() => setPage(meta.current_page + 1)}
                >
                  Selanjutnya
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <SiteFooter />
    </div>
  )
}
