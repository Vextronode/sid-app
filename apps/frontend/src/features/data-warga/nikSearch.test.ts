import { describe, expect, it } from 'vitest'
import { NIK_SEARCH_MESSAGES, nikSearchError } from './nikSearch'

describe('nikSearchError', () => {
  it.each([
    ['nama', 'Siti Aminah'],
    ['kosong', ''],
    ['6 digit kode wilayah', '320701'],
    ['12 digit', '320701150190'],
    ['15 digit', '320701150190100'],
    ['NIK lengkap', '3207011501900001'],
    ['spasi di sekeliling', '  320701  '],
    ['angka bercampur huruf (dicari di nama)', '3207a'],
  ])('membolehkan %s', (_, term) => {
    expect(nikSearchError(term)).toBeNull()
  })

  it.each([
    ['3 digit', '320', NIK_SEARCH_MESSAGES.tooShort],
    ['5 digit', '32070', NIK_SEARCH_MESSAGES.tooShort],
    ['7 digit', '3207011', NIK_SEARCH_MESSAGES.prefixLength],
    ['9 digit', '320701150', NIK_SEARCH_MESSAGES.prefixLength],
    ['11 digit', '32070115019', NIK_SEARCH_MESSAGES.prefixLength],
    ['17 digit', '32070115019000011', NIK_SEARCH_MESSAGES.tooLong],
  ])('menolak %s', (_, term, message) => {
    expect(nikSearchError(term)).toBe(message)
  })
})
