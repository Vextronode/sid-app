import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}))

vi.mock('@/lib/api', () => ({ default: api }))

import {
  emptyMember,
  familyHeadTakenBy,
  isFamilyRoleAllowed,
  requiresKtp,
  useCitizenDataSubmission,
} from './useCitizenDataSubmission'
import { toLocalDateString } from '@/shared/lib/localDate'

const STATUS_URL = '/api/public/citizen-data-submissions/status'

const OPTIONS = {
  rts: [],
  occupations: [],
  religions: [],
  last_educations: [],
  family_roles: [],
  marital_statuses: [],
  max_members: 15,
}

const STATUS = {
  code: 'PD-ABCD-EFGH',
  status: 'pending',
  scope: 'family',
  members: ['Budi'],
  notes: null,
  submitted_at: '2026-12-01T08:00:00+07:00',
  decided_at: null,
}

describe('useCitizenDataSubmission: cek status dengan kode pengajuan', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    api.get.mockResolvedValue({ data: { data: OPTIONS } })
    api.post.mockResolvedValue({ data: { data: STATUS } })
  })

  it('asks for a code and a 16-digit No KK before calling the server', async () => {
    const { result } = renderHook(() => useCitizenDataSubmission())
    await waitFor(() => expect(result.current.options).not.toBeNull())

    await act(async () => {
      await result.current.checkByCode('PD-ABCD-EFGH', '1234')
    })

    expect(result.current.lookupError).toBe('Isi kode pengajuan dan 16 digit No KK.')
    expect(result.current.showingStatus).toBe(false)
    expect(api.post).not.toHaveBeenCalled()
  })

  it('shows the status found by code + No KK and refreshes it the same way', async () => {
    const { result } = renderHook(() => useCitizenDataSubmission())
    await waitFor(() => expect(result.current.options).not.toBeNull())

    await act(async () => {
      await result.current.checkByCode(' PD-ABCD-EFGH ', '3207 0101 0190 0099')
    })

    const credentials = { code: 'PD-ABCD-EFGH', no_kk: '3207010101900099' }
    expect(api.post).toHaveBeenCalledWith(STATUS_URL, credentials)
    expect(result.current.showingStatus).toBe(true)
    expect(result.current.status?.code).toBe('PD-ABCD-EFGH')

    await act(async () => {
      await result.current.refreshStatus()
    })
    expect(api.post).toHaveBeenLastCalledWith(STATUS_URL, credentials)

    // Kode dan No KK tidak disimpan di perangkat yang dipinjam.
    expect(localStorage.getItem('sid_citizen_data_submission_token')).toBeNull()

    act(() => result.current.startOver())
    expect(result.current.showingStatus).toBe(false)
  })

  it('shows the server message when the code or No KK does not match', async () => {
    api.post.mockRejectedValue({
      response: { status: 404, data: { message: 'Kode pengajuan atau No KK tidak cocok.' } },
    })
    const { result } = renderHook(() => useCitizenDataSubmission())
    await waitFor(() => expect(result.current.options).not.toBeNull())

    await act(async () => {
      await result.current.checkByCode('PD-ABCD-EFGH', '3207010101900099')
    })

    expect(result.current.lookupError).toBe('Kode pengajuan atau No KK tidak cocok.')
    expect(result.current.showingStatus).toBe(false)
  })
})

function yearsAgo(years: number, dayOffset = 0) {
  const date = new Date()
  date.setFullYear(date.getFullYear() - years)
  date.setDate(date.getDate() + dayOffset)

  return toLocalDateString(date)
}

describe('requiresKtp (sama dengan aturan backend)', () => {
  it('requires a KTP from the 17th birthday', () => {
    expect(requiresKtp({ ...emptyMember(), date_of_birth: yearsAgo(17) })).toBe(true)
    expect(requiresKtp({ ...emptyMember(), date_of_birth: yearsAgo(17, 1) })).toBe(false)
    expect(requiresKtp({ ...emptyMember(), date_of_birth: yearsAgo(8) })).toBe(false)
  })

  it('requires a KTP for anyone who has been married, whatever the age', () => {
    expect(
      requiresKtp({ ...emptyMember(), date_of_birth: yearsAgo(16), marital_status: 'kawin' }),
    ).toBe(true)
    expect(
      requiresKtp({ ...emptyMember(), date_of_birth: yearsAgo(16), marital_status: 'belum_kawin' }),
    ).toBe(false)
  })

  it('does not require a KTP before the birth date is known', () => {
    expect(requiresKtp(emptyMember())).toBe(false)
  })
})

describe('isFamilyRoleAllowed (sama dengan aturan backend)', () => {
  it('matches suami/istri to gender and requires having been married', () => {
    expect(isFamilyRoleAllowed('suami', 'L', 'kawin')).toBe(true)
    expect(isFamilyRoleAllowed('suami', 'P', 'kawin')).toBe(false)
    expect(isFamilyRoleAllowed('istri', 'P', 'cerai_mati')).toBe(true)
    expect(isFamilyRoleAllowed('istri', 'L', 'kawin')).toBe(false)
    expect(isFamilyRoleAllowed('istri', 'P', 'belum_kawin')).toBe(false)
  })

  it('requires having been married for in-laws and parents only', () => {
    expect(isFamilyRoleAllowed('menantu', 'L', 'belum_kawin')).toBe(false)
    expect(isFamilyRoleAllowed('orang_tua', 'P', 'belum_kawin')).toBe(false)
    expect(isFamilyRoleAllowed('mertua', 'L', 'kawin')).toBe(true)
    expect(isFamilyRoleAllowed('anak', 'P', 'belum_kawin')).toBe(true)
    expect(isFamilyRoleAllowed('kepala_keluarga', 'P', 'belum_kawin')).toBe(true)
  })
})

describe('familyHeadTakenBy (satu KK, satu Kepala Keluarga)', () => {
  const member = (name: string, family_role: string) => ({ ...emptyMember(), name, family_role })

  it('names the other member who already chose Kepala Keluarga', () => {
    const members = [member('Budi', 'kepala_keluarga'), member('Sari', 'istri'), member('', '')]

    expect(familyHeadTakenBy(members, 1)).toBe('Anggota 1 (Budi)')
    expect(familyHeadTakenBy(members, 2)).toBe('Anggota 1 (Budi)')
  })

  it('leaves Kepala Keluarga open for the member who holds it and when nobody does', () => {
    const members = [member('Budi', 'kepala_keluarga'), member('Sari', 'istri')]

    expect(familyHeadTakenBy(members, 0)).toBeUndefined()
    expect(familyHeadTakenBy([member('Sari', 'istri'), member('', 'anak')], 0)).toBeUndefined()
  })

  it('falls back to the member number while the name is still empty', () => {
    expect(familyHeadTakenBy([member('Sari', 'istri'), member(' ', 'kepala_keluarga')], 0)).toBe(
      'Anggota 2',
    )
  })
})
