import { Component, useEffect, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { RefreshCw, RotateCw } from 'lucide-react'

import { PageLoader } from '@/components/ui/PageLoader'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { canAutoReload, isChunkLoadError, markAutoReload } from '../utils/chunkError'
import { ErrorState, GalatAction } from './ErrorState'
import type { ErrorStateVariant } from './ErrorState'
import { StandaloneErrorPage } from './StandaloneErrorPage'

type FallbackOptions = {
  // page di layout publik dan halaman mandiri, panel di layout pejabat.
  variant?: ErrorStateVariant
  // Tanpa layout (header/sidebar ikut gagal atau belum ada): pakai
  // StandaloneErrorPage.
  standalone?: boolean
  // Aksi kedua halaman crash. Tautan biasa (muat ulang penuh), karena boundary
  // terluar berada di luar router dan state halaman yang crash ikut dibuang.
  homeHref?: string
  homeLabel?: string
}

type ErrorBoundaryProps = FallbackOptions & {
  children: ReactNode
  // Nilai yang berubah saat pindah halaman (pathname): galat dilupakan agar
  // halaman tujuan dirender normal, tanpa me-remount halaman yang sehat.
  resetKey?: unknown
}

type ErrorBoundaryState = {
  hasError: boolean
  error: unknown
  resetKey: unknown
}

/**
 * Menangkap galat render (crash komponen) dan potongan halaman lazy yang
 * gagal dimuat, lalu menampilkan halaman galat alih-alih layar putih.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return { hasError: true, error }
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (Object.is(props.resetKey, state.resetKey)) return null

    return { hasError: false, error: null, resetKey: props.resetKey }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Halaman gagal ditampilkan.', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) return this.props.children

    const { variant, standalone, homeHref, homeLabel } = this.props

    return (
      <ErrorFallback
        error={this.state.error}
        variant={variant}
        standalone={standalone}
        homeHref={homeHref}
        homeLabel={homeLabel}
      />
    )
  }
}

function reloadPage() {
  window.location.reload()
}

function ErrorFallback({
  error,
  variant = 'page',
  standalone = false,
  homeHref = '/',
  homeLabel = 'Ke Beranda',
}: FallbackOptions & { error: unknown }) {
  const online = useOnlineStatus()
  const chunkError = isChunkLoadError(error)
  // Potongan halaman gagal dimuat padahal online: hampir selalu karena
  // aplikasi baru dirilis ulang. Muat ulang otomatis sekali (dibatasi jeda di
  // chunkError.ts); bila masih gagal, pengguna memilih sendiri.
  const [autoReload] = useState(() => chunkError && navigator.onLine && canAutoReload())

  useEffect(() => {
    if (!autoReload) return

    markAutoReload()
    reloadPage()
  }, [autoReload])

  // Gagal dimuat karena offline: muat ulang begitu koneksi kembali.
  useEffect(() => {
    if (!chunkError) return undefined

    window.addEventListener('online', reloadPage)
    return () => window.removeEventListener('online', reloadPage)
  }, [chunkError])

  if (autoReload) {
    return <PageLoader fullscreen={standalone} label="Memuat versi terbaru..." />
  }

  let state: ReactNode

  if (chunkError && !online) {
    state = (
      <ErrorState
        kind="offline"
        variant={variant}
        actions={
          <GalatAction icon={RefreshCw} onClick={reloadPage}>
            Coba lagi
          </GalatAction>
        }
      />
    )
  } else if (chunkError) {
    state = (
      <ErrorState
        kind="update"
        variant={variant}
        actions={
          <GalatAction icon={RefreshCw} onClick={reloadPage}>
            Muat ulang
          </GalatAction>
        }
      />
    )
  } else {
    // Crash di sisi aplikasi: bukan respons HTTP, jadi tanpa kode galat.
    state = (
      <ErrorState
        kind="server-error"
        variant={variant}
        code={null}
        actions={
          <>
            <GalatAction icon={RotateCw} onClick={reloadPage}>
              Muat ulang halaman
            </GalatAction>
            <GalatAction tone="secondary" href={homeHref}>
              {homeLabel}
            </GalatAction>
          </>
        }
      />
    )
  }

  return standalone ? <StandaloneErrorPage>{state}</StandaloneErrorPage> : state
}
