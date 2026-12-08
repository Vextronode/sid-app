// ==========================================
// DossierParts.tsx
// Bagian-bagian panel berkas pada LetterDossierModal.
// ==========================================

import '@/styles/surat-dokumen.css'
import { useId } from 'react'
import type { ReactNode } from 'react'

import { formatApprovalLevel, formatDossierDateTime, getApprovalActor } from './dossierFormat'
import type { LetterApproval } from '@/types'

export function DossierSection({ title, children }: { title: string; children?: ReactNode }) {
  const headingId = useId()

  return (
    <section className="sid-dossier-section" aria-labelledby={headingId}>
      <h3 id={headingId}>{title}</h3>
      {children}
    </section>
  )
}

export type DossierFact = { label: ReactNode; value: ReactNode; key?: string }

/**
 * Tabel label-nilai dua kolom (data pemohon, isian surat, saksi); baris
 * tanpa nilai dilewati. `label` menamai tabel bagi pembaca layar.
 */
export function DossierFacts({ items, label }: { items: DossierFact[]; label?: string }) {
  const rows = items.filter(
    (item) => item.value !== null && item.value !== undefined && item.value !== '',
  )

  if (!rows.length) return null

  return (
    <table className="sid-dossier-facts" aria-label={label}>
      <tbody>
        {rows.map((item, index) => (
          <tr key={item.key ?? (typeof item.label === 'string' ? item.label : index)}>
            <th scope="row">{item.label}</th>
            <td>{item.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function DossierQuote({ children, tone }: { children: ReactNode; tone?: string }) {
  return <p className={`sid-dossier-quote${tone ? ` ${tone}` : ''}`}>{children}</p>
}

/** Riwayat keputusan yang sudah terjadi, urut waktu. */
export function ApprovalTimeline({ approvals = [] }: { approvals?: LetterApproval[] }) {
  const sorted = [...approvals].sort(
    (first, second) =>
      new Date(first?.created_at ?? 0).getTime() - new Date(second?.created_at ?? 0).getTime(),
  )

  if (!sorted.length) {
    return <p className="sid-dossier-muted">Belum ada keputusan.</p>
  }

  return (
    <ol className="sid-dossier-timeline">
      {sorted.map((approval) => {
        const rejected = approval.action !== 'approved'

        return (
          <li key={approval.id} className={rejected ? 'rejected' : 'done'}>
            <p className="sid-dossier-timeline-title">
              {formatApprovalLevel(approval.approval_level)}{' '}
              <span>{rejected ? 'menolak' : 'menyetujui'}</span>
            </p>
            <p className="sid-dossier-timeline-meta">
              {getApprovalActor(approval)}, {formatDossierDateTime(approval.created_at) ?? '-'}
            </p>
            {approval.notes && <p className="sid-dossier-timeline-note">{approval.notes}</p>}
          </li>
        )
      })}
    </ol>
  )
}
