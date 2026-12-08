import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { usePublicNews } from '@/features/berita/usePublicNews'
import { usePublicVillageInfo } from '@/features/info-desa/usePublicVillageInfo'
import { BeritaPage } from './BeritaPage'

const mockedUsePublicNews = vi.mocked(usePublicNews, { partial: true, deep: true })

vi.mock('@/features/berita/usePublicNews', () => ({
  usePublicNews: vi.fn(),
}))

const mockedVillageInfo = vi.mocked(usePublicVillageInfo, { partial: true, deep: true })

vi.mock('@/features/info-desa/usePublicVillageInfo', () => ({
  usePublicVillageInfo: vi.fn(),
}))

describe('BeritaPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedVillageInfo.mockReturnValue({ village: null })
  })

  const renderPage = () =>
    render(
      <MemoryRouter>
        <BeritaPage />
      </MemoryRouter>,
    )

  // Satu instalasi = satu desa: nama desa dibaca dari data desa, bukan teks tetap.
  it('names the village from the village data', () => {
    mockedVillageInfo.mockReturnValue({ village: { name: 'Sukamaju' } })
    mockedUsePublicNews.mockReturnValue({ news: [], loading: false, error: null })

    renderPage()

    expect(
      screen.getByRole('heading', { level: 1, name: 'Berita Desa Sukamaju' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Kabar dan informasi terbaru dari Desa Sukamaju.')).toBeInTheDocument()
  })

  it('shows a loading state while public news is being fetched', () => {
    mockedUsePublicNews.mockReturnValue({ news: [], loading: true, error: null })

    renderPage()

    expect(screen.getByRole('status')).toHaveTextContent('Memuat berita...')
  })

  it('shows the API error instead of an empty success state', () => {
    mockedUsePublicNews.mockReturnValue({
      news: [],
      loading: false,
      error: 'Gagal memuat berita.',
    })

    renderPage()

    expect(screen.getByRole('alert')).toHaveTextContent('Gagal memuat berita.')
    expect(screen.queryByText('Belum ada berita yang dipublikasikan.')).not.toBeInTheDocument()
  })

  it('shows an explicit empty state when the public API has no news', () => {
    mockedUsePublicNews.mockReturnValue({ news: [], loading: false, error: null })

    renderPage()

    expect(screen.getByRole('status')).toHaveTextContent('Belum ada berita yang dipublikasikan.')
  })

  it('renders news supplied by the public API hook', () => {
    mockedUsePublicNews.mockReturnValue({
      news: [
        {
          id: 1,
          title: 'Pengumuman Posyandu',
          categories: [],
          category: null,
          date: '1 Juli 2026',
          excerpt: '',
          imageUrl: null,
          content: ['Informasi jadwal posyandu.'],
          isFeatured: false,
        },
        {
          id: 2,
          title: 'Jadwal Posyandu Bulan Ini',
          categories: [],
          category: null,
          date: '2 Juli 2026',
          excerpt: 'Jadwal posyandu bulan ini.',
          imageUrl: null,
          content: ['Pelayanan posyandu dilaksanakan pada minggu kedua.'],
          isFeatured: false,
        },
      ],
      loading: false,
      error: null,
    })

    renderPage()

    expect(screen.getByRole('heading', { name: 'Pengumuman Posyandu' })).toBeInTheDocument()
    expect(screen.getByText('Jadwal posyandu bulan ini.')).toBeInTheDocument()
  })
})
