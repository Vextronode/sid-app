import { afterEach, describe, expect, it } from 'vitest'

import { canAutoReload, isChunkLoadError, markAutoReload } from './chunkError'

describe('isChunkLoadError', () => {
  it.each([
    // Chrome
    'Failed to fetch dynamically imported module: https://desa.example/assets/KelolaBeritaPage-3f2a.js',
    // Firefox
    'error loading dynamically imported module: https://desa.example/assets/KelolaBeritaPage-3f2a.js',
    // Safari
    'Importing a module script failed.',
    // Pemuat CSS Vite
    'Unable to preload CSS for /assets/KelolaBeritaPage-3f2a.css',
  ])('recognises a lazy page that failed to load: %s', (message) => {
    expect(isChunkLoadError(new TypeError(message))).toBe(true)
  })

  it('recognises ChunkLoadError by name', () => {
    const error = new Error('Loading failed')
    error.name = 'ChunkLoadError'

    expect(isChunkLoadError(error)).toBe(true)
  })

  it('does not treat ordinary render errors as chunk errors', () => {
    expect(
      isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'nik')")),
    ).toBe(false)
    expect(isChunkLoadError(null)).toBe(false)
    expect(isChunkLoadError('Failed to fetch dynamically imported module')).toBe(false)
  })
})

describe('automatic reload cooldown', () => {
  afterEach(() => {
    window.sessionStorage.clear()
  })

  it('allows at most one automatic reload every 30 seconds', () => {
    const start = 1_800_000_000_000

    expect(canAutoReload(start)).toBe(true)

    markAutoReload(start)

    expect(canAutoReload(start + 29_000)).toBe(false)
    expect(canAutoReload(start + 31_000)).toBe(true)
  })
})
