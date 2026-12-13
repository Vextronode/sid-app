// ==========================================
// DetailBeritaPage.tsx
// Halaman detail berita publik.
// Ditata dengan utility Tailwind, di bawah .pub milik MainLayout.
// ==========================================

import { useParams } from 'react-router-dom'
import { Newspaper } from 'lucide-react'

import { MainContent } from '@/features/berita/components/MainContent'
import { SidebarBerita } from '@/features/berita/components/SidebarBerita'

// Hook data berita dari API
import { usePublicNews } from '@/features/berita/usePublicNews'
import { PageLoader } from '@/components/ui/PageLoader'
import { errorBox } from '@/features/beranda/publicClasses'
import { ErrorState, GalatAction } from '@/features/halaman-galat/components/ErrorState'
import { HAL_BERANDA, HAL_BERITA } from '@/lib/constants/routes'

export function DetailBeritaPage() {
  const { id } = useParams()

  const { news, loading, error } = usePublicNews()

  // ==========================================
  // STATE LOADING & ERROR
  // ==========================================

  if (loading) {
    return (
      <div className="bd-container pt-[clamp(32px,20px+3vw,64px)]">
        <PageLoader label="Memuat berita..." />
      </div>
    )
  }

  if (error) {
    return (
      <div className="bd-container pt-[clamp(32px,20px+3vw,64px)]">
        <p role="alert" className={errorBox}>
          {error}
        </p>
      </div>
    )
  }

  // ==========================================
  // CARI BERITA
  // String() dipakai supaya aman untuk ID
  // berupa angka maupun UUID.
  // ==========================================

  const beritaDetail = news.find((item) => String(item.id) === String(id))

  // ==========================================
  // BERITA LAIN
  // ==========================================

  const beritaLain = news.filter((item) => String(item.id) !== String(id)).slice(0, 5)

  // ==========================================
  // BERITA TIDAK DITEMUKAN
  // Halaman galat 404 dengan teks khusus berita. Tanpa kode galat: daftar
  // berita termuat normal, hanya beritanya yang tidak ada.
  // ==========================================

  if (!beritaDetail) {
    return (
      <ErrorState
        kind="not-found"
        title="Berita tidak ditemukan"
        description="Berita ini mungkin sudah dihapus, atau alamatnya salah. Berita desa lainnya tetap bisa dibaca di halaman Berita."
        code={null}
        actions={
          <>
            <GalatAction to={HAL_BERITA} icon={Newspaper}>
              Lihat semua berita
            </GalatAction>
            <GalatAction to={HAL_BERANDA} tone="secondary">
              Ke Beranda
            </GalatAction>
          </>
        }
      />
    )
  }

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="bd-container pt-[clamp(32px,20px+3vw,64px)]">
      <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)] lg:gap-16">
        {/* ====================================
              KONTEN BERITA
          ==================================== */}

        <MainContent berita={beritaDetail} />

        {/* ====================================
              SIDEBAR BERITA
          ==================================== */}

        <SidebarBerita beritaLain={beritaLain} />
      </div>
    </div>
  )
}
