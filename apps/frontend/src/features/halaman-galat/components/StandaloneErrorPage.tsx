import '@/styles/halaman-galat.css'

import type { ReactNode } from 'react'

import { APP_NAME } from '@/lib/constants/app'

/**
 * Kerangka halaman galat tanpa layout desa: dipakai saat aplikasi crash di
 * luar layout atau server tidak bisa dihubungi. Data desa (nama, lambang)
 * tidak tersedia di saat seperti itu, jadi yang tampil logo dan nama aplikasi
 * yang ikut dibundel. Tautan logo memuat ulang penuh ke beranda.
 */
export function StandaloneErrorPage({ children }: { children: ReactNode }) {
  return (
    <div className="sid-galat-standalone">
      <header className="sid-galat-standalone-bar">
        <div className="sid-galat-standalone-bar-inner">
          <a href="/" className="sid-galat-standalone-brand">
            <img src="/assets/image/Logo-SID-mark.webp" alt="" width={40} height={40} />
            <span>{APP_NAME}</span>
          </a>
        </div>
      </header>

      <main className="sid-galat-standalone-main">{children}</main>
    </div>
  )
}
