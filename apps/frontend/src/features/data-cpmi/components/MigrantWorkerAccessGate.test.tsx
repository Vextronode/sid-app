import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }))

vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useAuth: () => ({ user: auth.user }),
}))

import { MigrantWorkerAccessGate } from './MigrantWorkerAccessGate'

function renderGate() {
  return render(
    <MemoryRouter>
      <MigrantWorkerAccessGate>
        <p>Daftar CPMI</p>
      </MigrantWorkerAccessGate>
    </MemoryRouter>,
  )
}

describe('MigrantWorkerAccessGate', () => {
  afterEach(() => {
    auth.user = null
  })

  it('shows the page to officials with access', () => {
    auth.user = { role: 'kepala_desa', can_view_migrant_workers: true }

    renderGate()

    expect(screen.getByText('Daftar CPMI')).toBeInTheDocument()
  })

  it('explains the requirement to a Kepala Dusun without a wilayah', () => {
    auth.user = { role: 'kadus', can_view_migrant_workers: false }

    renderGate()

    expect(screen.queryByText('Daftar CPMI')).not.toBeInTheDocument()
    expect(
      screen.getByText(/Data CPMI hanya bisa dibuka bila akun Anda sudah memiliki wilayah jabatan/),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ke Ringkasan' })).toHaveAttribute(
      'href',
      '/admin/kadus',
    )
  })
})
