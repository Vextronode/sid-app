import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }))

vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useAuth: () => ({ user: auth.user }),
}))

import { CitizenBusinessAccessGate } from './CitizenBusinessAccessGate'

function renderGate() {
  return render(
    <MemoryRouter>
      <CitizenBusinessAccessGate>
        <p>Daftar usaha warga</p>
      </CitizenBusinessAccessGate>
    </MemoryRouter>,
  )
}

describe('CitizenBusinessAccessGate', () => {
  afterEach(() => {
    auth.user = null
  })

  it('shows the page to officials with access', () => {
    auth.user = { role: 'kasi_pemerintahan', can_view_citizen_businesses: true }

    renderGate()

    expect(screen.getByText('Daftar usaha warga')).toBeInTheDocument()
  })

  it('explains the requirement to an RT without a wilayah instead of silently redirecting', () => {
    auth.user = { role: 'rt', can_view_citizen_businesses: false }

    renderGate()

    expect(screen.queryByText('Daftar usaha warga')).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Anda tidak punya akses ke halaman ini' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        /Data Usaha Warga hanya bisa dibuka bila akun Anda sudah memiliki wilayah jabatan/,
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ke Ringkasan' })).toHaveAttribute('href', '/admin/rt')
    expect(screen.getByText('Kode galat 403')).toBeInTheDocument()
  })
})
