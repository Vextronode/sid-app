import { useEffect, useState } from 'react'
import { AlertTriangle, Check, X } from 'lucide-react'

import { PhotoZoom } from '@/features/aktivasi-akun/components/PhotoZoom'
import {
  fetchSubmissionPhoto,
  memberKtpUrl,
  submissionPhotoUrl,
} from '@/features/pengajuan-data/api'
import type { CitizenDataSubmission } from '@/features/pengajuan-data/api'

const FAMILY_ROLE_LABELS: Record<string, string> = {
  kepala_keluarga: 'Kepala Keluarga',
  suami: 'Suami',
  istri: 'Istri',
  anak: 'Anak',
  menantu: 'Menantu',
  cucu: 'Cucu',
  orang_tua: 'Orang Tua',
  mertua: 'Mertua',
  famili_lain: 'Famili Lain',
  pembantu: 'Pembantu',
  lainnya: 'Lainnya',
}

// Foto dari disk privat, dimuat lewat sesi sebagai object URL.
function useSubmissionPhoto(path: string | null) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!path) return undefined

    let objectUrl: string | null = null
    let cancelled = false

    fetchSubmissionPhoto(path)
      .then((response) => {
        objectUrl = URL.createObjectURL(response.data)
        if (cancelled) URL.revokeObjectURL(objectUrl)
        else setUrl(objectUrl)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [path])

  return { url, failed }
}

function Photo({ path, alt }: { path: string | null; alt: string }) {
  const { url, failed } = useSubmissionPhoto(path)

  if (!path) return <p className="sid-admin-cell-meta">Tidak ada foto.</p>
  if (failed) return <p className="sid-admin-cell-meta">Foto gagal dimuat.</p>
  if (!url) return <p className="sid-admin-cell-meta">Memuat foto...</p>

  return <PhotoZoom src={url} alt={alt} />
}

/**
 * Rincian satu pengajuan data penduduk untuk pemeriksa: data KK, foto KK,
 * foto wajah pengaju, dan anggota beserta foto KTP. Foto hanya ada selama
 * pengajuan menunggu (dihapus begitu diputuskan).
 */
export function SubmissionDetail({
  submission,
  busy,
  onApprove,
  onReject,
  onClose,
}: {
  submission: CitizenDataSubmission
  busy: boolean
  onApprove: () => void
  onReject: () => void
  onClose: () => void
}) {
  const pending = submission.status === 'pending'
  const registered = submission.members.filter((member) => member.registered)
  const applicant = submission.members.find((member) => member.is_applicant)
  const wilayah = [
    submission.area.rt && `RT ${submission.area.rt}`,
    submission.area.rw && `RW ${submission.area.rw}`,
    submission.area.hamlet,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <section className="sid-wilayah-table-card sid-data-review" aria-label="Rincian pengajuan">
      <div className="sid-wilayah-table-toolbar">
        <div>
          <h3>Rincian Pengajuan {submission.code ?? `#${submission.id}`}</h3>
          <p>
            {submission.scope === 'family' ? 'Satu KK' : 'Perorangan'} · diajukan oleh{' '}
            {applicant?.name ?? '-'}
          </p>
        </div>
        <button
          type="button"
          className="sid-btn sid-btn-secondary sid-data-review-close"
          onClick={onClose}
        >
          Tutup
        </button>
      </div>

      {pending && registered.length > 0 && (
        <div className="sid-kelola-wilayah-error" role="alert">
          <AlertTriangle size={14} aria-hidden="true" /> NIK atas nama{' '}
          {registered.map((member) => member.name).join(', ')} sudah terdata di data warga.
          Pengajuan tidak dapat disetujui; tolak dengan catatan, atau perbarui warga itu lewat Data
          Penduduk.
        </div>
      )}

      <dl className="sid-data-review-facts">
        <dt>No KK</dt>
        <dd>
          {submission.no_kk ?? submission.no_kk_masked}
          {pending && (
            <small className="sid-admin-cell-meta">
              {submission.family_exists
                ? 'KK sudah ada di data desa: anggota masuk ke KK ini.'
                : 'KK belum ada: KK baru dibuat saat disetujui.'}
            </small>
          )}
        </dd>
        <dt>Alamat</dt>
        <dd>{submission.family_address}</dd>
        <dt>Wilayah</dt>
        <dd>{wilayah || '-'}</dd>
        <dt>Kependudukan</dt>
        <dd>
          {submission.residency_type === 'pendatang'
            ? `Pendatang${submission.origin_region ? ` dari ${submission.origin_region}` : ''}`
            : 'Lokal'}
        </dd>
        <dt>Nomor HP</dt>
        <dd>{submission.phone ?? submission.phone_masked}</dd>
        {!pending && (
          <>
            <dt>Diputuskan</dt>
            <dd>
              {submission.decided_by ?? '-'}
              {submission.decision_notes && (
                <small className="sid-admin-cell-meta">Catatan: {submission.decision_notes}</small>
              )}
              {submission.purge_at && (
                <small className="sid-admin-cell-meta">
                  Dihapus otomatis{' '}
                  {new Date(submission.purge_at).toLocaleDateString('id-ID', { dateStyle: 'long' })}
                </small>
              )}
            </dd>
          </>
        )}
      </dl>

      {pending && (
        <div className="sid-data-review-photos">
          <figure>
            <figcaption>Foto Kartu Keluarga</figcaption>
            <Photo
              path={submission.has_kk_photo ? submissionPhotoUrl(submission.id, 'kk') : null}
              alt="Foto Kartu Keluarga"
            />
          </figure>
          <figure>
            <figcaption>Foto wajah pengaju</figcaption>
            <Photo
              path={submission.has_face_photo ? submissionPhotoUrl(submission.id, 'face') : null}
              alt="Foto wajah pengaju"
            />
          </figure>
        </div>
      )}

      <div className="sid-data-review-members">
        {submission.members.map((member) => (
          <article key={member.id} className="sid-data-review-member">
            <header>
              <strong>{member.name}</strong>
              <small className="sid-admin-cell-meta">
                {FAMILY_ROLE_LABELS[member.family_role] ?? member.family_role}
                {member.is_applicant ? ' · Pengaju' : ''}
              </small>
              {member.registered && (
                <span className="sid-operator-status danger">Sudah terdata</span>
              )}
            </header>
            <dl className="sid-data-review-facts">
              <dt>NIK</dt>
              <dd>{member.nik ?? member.nik_masked}</dd>
              <dt>TTL</dt>
              <dd>{[member.place_of_birth, member.date_of_birth].filter(Boolean).join(', ')}</dd>
              <dt>Jenis kelamin</dt>
              <dd>{member.gender === 'L' ? 'Laki-laki' : 'Perempuan'}</dd>
              <dt>Status kawin</dt>
              <dd>{member.marital_status_label ?? '-'}</dd>
              <dt>Pekerjaan</dt>
              <dd>{member.occupation ?? '-'}</dd>
              <dt>Orang tua</dt>
              <dd>
                {[member.father_name_text, member.mother_name_text].filter(Boolean).join(' & ') ||
                  '-'}
              </dd>
            </dl>
            {pending && (
              <figure>
                <figcaption>Foto KTP</figcaption>
                <Photo
                  path={member.has_ktp_photo ? memberKtpUrl(submission.id, member.id) : null}
                  alt={`Foto KTP ${member.name}`}
                />
              </figure>
            )}
          </article>
        ))}
      </div>

      {pending && (
        <div className="sid-data-review-actions">
          <button
            type="button"
            className="sid-btn sid-btn-danger"
            onClick={onReject}
            disabled={busy}
          >
            <X size={16} aria-hidden="true" /> Tolak
          </button>
          <button
            type="button"
            className="sid-btn sid-btn-primary"
            onClick={onApprove}
            disabled={busy || registered.length > 0}
          >
            <Check size={16} aria-hidden="true" /> Setujui &amp; Masukkan ke Data Penduduk
          </button>
        </div>
      )}
    </section>
  )
}
