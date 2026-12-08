import { describe, expect, it } from 'vitest'

import { assetRowsFrom, assetsPayload } from './productiveAssets'

describe('assetRowsFrom', () => {
  it('turns the stored object into one row per asset', () => {
    expect(assetRowsFrom({ kendaraan: 'motor', ternak: null })).toEqual([
      { jenis: 'kendaraan', keterangan: 'motor' },
      { jenis: 'ternak', keterangan: '' },
    ])
  })

  it('reads older lists and non-text values as plain text', () => {
    expect(assetRowsFrom(['sawah', 'ternak'])).toEqual([
      { jenis: 'sawah', keterangan: '' },
      { jenis: 'ternak', keterangan: '' },
    ])
    expect(
      assetRowsFrom({
        sawah: 2,
        toko: true,
        kendaraan: { motor: 1, mobil: null },
        alat: ['a', 'b'],
      }),
    ).toEqual([
      { jenis: 'sawah', keterangan: '2' },
      { jenis: 'toko', keterangan: 'Ya' },
      { jenis: 'kendaraan', keterangan: 'motor: 1, mobil' },
      { jenis: 'alat', keterangan: 'a, b' },
    ])
  })

  it('has no rows when nothing was recorded', () => {
    expect(assetRowsFrom(null)).toEqual([])
    expect(assetRowsFrom(undefined)).toEqual([])
    expect(assetRowsFrom('')).toEqual([])
  })
})

describe('assetsPayload', () => {
  it('builds the object the API stores, empty details becoming null', () => {
    expect(
      assetsPayload([
        { jenis: ' Kendaraan ', keterangan: ' 1 motor ' },
        { jenis: 'Ternak', keterangan: '' },
        { jenis: '', keterangan: '' },
      ]),
    ).toEqual({ value: { Kendaraan: '1 motor', Ternak: null } })
  })

  it('clears the assets when no row is left', () => {
    expect(assetsPayload([])).toEqual({ value: null })
    expect(assetsPayload([{ jenis: ' ', keterangan: '' }])).toEqual({ value: null })
  })

  it('rejects a detail without a type and a type listed twice', () => {
    expect(assetsPayload([{ jenis: '', keterangan: '2 ekor' }])).toEqual({
      error: 'Isi jenis aset untuk setiap aset yang diberi keterangan.',
    })
    expect(
      assetsPayload([
        { jenis: 'Ternak', keterangan: 'sapi' },
        { jenis: 'ternak ', keterangan: 'kambing' },
      ]),
    ).toEqual({ error: 'Jenis aset "ternak" tercantum lebih dari sekali.' })
  })
})
