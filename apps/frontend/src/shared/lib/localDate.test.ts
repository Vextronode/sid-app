import { describe, expect, it } from 'vitest'
import { parseLocalDate, toLocalDateString, todayDate } from './localDate'

describe('localDate', () => {
  it('formats the local calendar date, not the UTC one', () => {
    // 00.30 waktu lokal: di zona UTC+7 versi UTC-nya masih tanggal kemarin.
    expect(toLocalDateString(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
    expect(toLocalDateString(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
  })

  it('returns today in YYYY-MM-DD', () => {
    expect(todayDate()).toBe(toLocalDateString(new Date()))
  })

  it('parses YYYY-MM-DD as local midnight', () => {
    const date = parseLocalDate('2009-03-07')
    expect(date?.getFullYear()).toBe(2009)
    expect(date?.getMonth()).toBe(2)
    expect(date?.getDate()).toBe(7)
    expect(date?.getHours()).toBe(0)
  })

  it('rejects unknown formats', () => {
    expect(parseLocalDate('')).toBeNull()
    expect(parseLocalDate('07/03/2009')).toBeNull()
  })
})
