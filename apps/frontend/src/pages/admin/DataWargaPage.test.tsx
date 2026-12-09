import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NIK_SEARCH_HINT, NIK_SEARCH_MESSAGES } from '@/features/data-warga/nikSearch'

const list = vi.hoisted(() => ({ setSearch: vi.fn() }))

vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1', role: 'staf_sid' } }),
}))
vi.mock('@/components/layout/SiteFooter', () => ({ SiteFooter: (): null => null }))
vi.mock('@/features/data-warga/components/FamilyManagementPanel', () => ({
  default: (): null => null,
}))
vi.mock('@/features/pekerjaan/api', () => ({
  getOccupations: () => Promise.resolve({ data: { data: [] } }),
}))
vi.mock('@/features/disabilitas-penyakit/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/disabilitas-penyakit/api')>()),
  getHealthConditions: () => Promise.resolve({ data: { data: [] } }),
}))
vi.mock('@/features/data-warga/hooks/useFamilyList', () => ({
  useFamilyList: () => ({ options: [], reload: vi.fn() }),
}))
vi.mock('@/features/data-warga/hooks/useWargaList', () => ({
  useWargaList: () => ({
    data: [],
    loading: false,
    error: null,
    totalItems: 0,
    reload: vi.fn(),
    setSearch: list.setSearch,
    filters: { hamletId: '', rwId: '', rtId: '' },
    setFilter: vi.fn(),
    resetWilayah: vi.fn(),
    wilayahActiveCount: 0,
    hamletOptions: [],
    rwOptions: [],
    rtOptions: [],
    citizenFilter: {
      filters: {
        agePreset: '',
        ageMin: '',
        ageMax: '',
        gender: '',
        familyHead: '',
        domicileStatus: '',
        isActive: '1',
        maritalStatus: '',
        lastEducation: '',
        occupationId: '',
        hasFamily: '',
        healthCondition: '',
      },
      setFilter: vi.fn(),
      reset: vi.fn(),
      params: { is_active: '1' },
      activeCount: 0,
      ageError: null,
    },
    currentPage: 1,
    setCurrentPage: vi.fn(),
    totalPages: 1,
    pageSize: 10,
    setPageSize: vi.fn(),
    addCitizen: vi.fn(),
    editCitizen: vi.fn(),
    deleteWarga: vi.fn(),
    previewWargaImport: vi.fn(),
    importWargaFromPreview: vi.fn(),
  }),
}))

import DataWargaPage from './DataWargaPage'

const searchBox = () => screen.getByRole('textbox', { name: 'Cari nama atau NIK warga' })

function search(value: string) {
  fireEvent.change(searchBox(), { target: { value } })
  fireEvent.submit(searchBox().closest('form') as HTMLFormElement)
}

describe('DataWargaPage pencarian NIK', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    render(
      <MemoryRouter>
        <DataWargaPage />
      </MemoryRouter>,
    )
  })

  it('shows which NIK searches are possible', () => {
    expect(screen.getByText(NIK_SEARCH_HINT)).toBeInTheDocument()
  })

  it('shows a message for a 9-digit NIK and does not search', () => {
    search('320701150')

    expect(screen.getByRole('alert')).toHaveTextContent(NIK_SEARCH_MESSAGES.prefixLength)
    expect(list.setSearch).not.toHaveBeenCalled()
  })

  it('searches a 6-digit region code, a 12-digit prefix, and a name', () => {
    search('320701')
    search('320701150190')
    search('Siti')

    expect(list.setSearch.mock.calls).toEqual([['320701'], ['320701150190'], ['Siti']])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('clears the message once the search is edited', () => {
    search('320')
    expect(screen.getByRole('alert')).toHaveTextContent(NIK_SEARCH_MESSAGES.tooShort)

    fireEvent.change(searchBox(), { target: { value: '3207' } })

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText(NIK_SEARCH_HINT)).toBeInTheDocument()
  })
})
