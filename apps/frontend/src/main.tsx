import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './shared/lib/queryClient'
import './index.css'
import '@/styles/sid-global.css'
import App from './App'
import { DialogHost } from '@/components/ui/DialogHost'
import { HorizontalScrollHints } from '@/components/ui/HorizontalScrollHints'
import { ToastHost } from '@/components/ui/ToastHost'
import { ConnectionBanner } from '@/features/halaman-galat/components/ConnectionBanner'
import { ErrorBoundary } from '@/features/halaman-galat/components/ErrorBoundary'

const root = document.getElementById('root')

if (!root) throw new Error('Elemen #root tidak ditemukan di index.html.')

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* Pengaman terakhir: galat di luar route (mis. di AuthProvider) tetap
          berakhir di halaman galat, bukan layar putih. */}
      <ErrorBoundary standalone>
        <App />
      </ErrorBoundary>
      <DialogHost />
      <ToastHost />
      <ConnectionBanner />
      <HorizontalScrollHints />
    </QueryClientProvider>
  </StrictMode>,
)
