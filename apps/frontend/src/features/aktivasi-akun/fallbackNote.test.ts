import { describe, expect, it } from 'vitest'

import { fallbackNote } from './fallbackNote'

describe('fallbackNote', () => {
  it('tells RW that requests reach them only when the RT post is vacant', () => {
    expect(fallbackNote('rw')).toContain('bila jabatan Ketua RT di wilayah Anda belum terisi')
  })

  it('tells Kepala Dusun that requests reach them only when RT and RW posts are vacant', () => {
    expect(fallbackNote('kadus')).toContain(
      'bila jabatan Ketua RT dan Ketua RW di wilayah Anda belum terisi',
    )
  })

  it('adds nothing for RT, who always receives the requests first, or for Staf SIDUTama', () => {
    expect(fallbackNote('rt')).toBeNull()
    expect(fallbackNote('staf_sid')).toBeNull()
    expect(fallbackNote(undefined)).toBeNull()
  })
})
