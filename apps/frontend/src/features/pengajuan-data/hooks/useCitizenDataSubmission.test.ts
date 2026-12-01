import { describe, expect, it } from 'vitest'

import { emptyMember, requiresKtp } from './useCitizenDataSubmission'

function yearsAgo(years: number, dayOffset = 0) {
  const date = new Date()
  date.setFullYear(date.getFullYear() - years)
  date.setDate(date.getDate() + dayOffset)

  return date.toISOString().slice(0, 10)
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
