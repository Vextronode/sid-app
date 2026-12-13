import '@/styles/public.css'
import '@/styles/halaman-galat.css'

import { useId } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'

import { GALAT_CONTENT } from '../galatContent'
import type { GalatKind } from '../galatContent'

// page: komposisi hero publik selebar layar (halaman publik dan halaman
// mandiri). panel: kartu di area konten dashboard pejabat; sidebar dan
// topbar tetap terlihat.
export type ErrorStateVariant = 'page' | 'panel'

type ErrorStateProps = {
  kind: GalatKind
  variant?: ErrorStateVariant
  // Pengganti teks bawaan jenis ini (galatContent.ts), mis. untuk berita
  // yang sudah dihapus atau menu dengan syarat akses khusus.
  title?: string
  description?: string
  // undefined: kode bawaan jenis ini; null: tanpa kode.
  code?: number | null
  // GalatAction: satu aksi utama, paling banyak satu aksi kedua.
  actions?: ReactNode
  // Baris status yang berubah, mis. hitung mundur coba lagi.
  status?: ReactNode
}

/**
 * Isi halaman galat: judul, penjelasan, aksi, dan bingkai gapura berisi
 * piktogram jenis galatnya. Tata letak mengikuti lebar wadah
 * (halaman-galat.css), jadi sama baiknya di desktop dan ponsel.
 */
export function ErrorState({
  kind,
  variant = 'page',
  title,
  description,
  code,
  actions,
  status,
}: ErrorStateProps) {
  const headingId = useId()
  const content = GALAT_CONTENT[kind]
  const Icon = content.icon
  const shownCode = code === undefined ? content.code : code

  const section = (
    <section
      className={`sid-galat sid-galat--${variant}`}
      aria-labelledby={headingId}
      data-galat={kind}
    >
      {/* Nginx menjawab alamat tak dikenal dengan 200 + index.html (soft 404):
          minta mesin pencari tidak mengindeksnya. React memindahkan meta ke
          <head> dan melepasnya lagi saat halaman ini ditinggalkan. */}
      {kind === 'not-found' && <meta name="robots" content="noindex" />}
      <div className="sid-galat-inner">
        <div className="sid-galat-body">
          <h1 id={headingId} className="sid-galat-title">
            {title ?? content.title}
          </h1>
          <p className="sid-galat-description">{description ?? content.description}</p>
          {actions && <div className="sid-galat-actions">{actions}</div>}
          {status}
          {shownCode != null && <p className="sid-galat-code">Kode galat {shownCode}</p>}
        </div>

        <div className="sid-galat-gapura" aria-hidden="true">
          <div className="sid-galat-gapura-frame">
            <Icon className="sid-galat-gapura-icon" strokeWidth={1.5} />
            <span className="sid-galat-gapura-line" />
          </div>
        </div>
      </div>
    </section>
  )

  return variant === 'panel' ? <div className="sid-galat-area">{section}</div> : section
}

type GalatActionTarget =
  // Pindah halaman di dalam aplikasi.
  | { to: string; href?: never; onClick?: never; disabled?: never }
  // Tautan biasa (muat ulang penuh): untuk halaman galat di luar router
  // atau setelah crash, agar state yang rusak ikut dibuang.
  | { href: string; to?: never; onClick?: never; disabled?: never }
  | { onClick: () => void; disabled?: boolean; to?: never; href?: never }

type GalatActionProps = GalatActionTarget & {
  children: ReactNode
  icon?: LucideIcon
  // primary: tombol utama. secondary: tautan teks bergaris padi di varian
  // page, tombol bergaris di varian panel.
  tone?: 'primary' | 'secondary'
}

export function GalatAction({
  children,
  icon: Icon,
  tone = 'primary',
  to,
  href,
  onClick,
  disabled,
}: GalatActionProps) {
  const className = `sid-galat-action sid-galat-action--${tone}`
  const body = (
    <>
      {Icon && <Icon size={20} strokeWidth={2.2} aria-hidden="true" />}
      {children}
    </>
  )

  if (to !== undefined) {
    return (
      <Link to={to} className={className}>
        {body}
      </Link>
    )
  }

  if (href !== undefined) {
    return (
      <a href={href} className={className}>
        {body}
      </a>
    )
  }

  return (
    <button type="button" className={className} onClick={onClick} disabled={disabled}>
      {body}
    </button>
  )
}
