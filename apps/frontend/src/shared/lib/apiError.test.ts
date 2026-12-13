import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({ notifyError: vi.fn() }))
vi.mock('./toast', () => toast)

import {
  getApiErrorMessage,
  notifyApiError,
  OFFLINE_MESSAGE,
  PAYLOAD_TOO_LARGE_MESSAGE,
  responseError,
} from './apiError'

describe('getApiErrorMessage for errors without a backend message', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('explains an upload the web server rejected for its size (413 HTML page)', () => {
    const error = {
      isAxiosError: true,
      response: { status: 413, data: '<html><h1>413 Request Entity Too Large</h1></html>' },
    }

    expect(getApiErrorMessage(error, 'Gagal mengunggah dokumen.')).toBe(PAYLOAD_TOO_LARGE_MESSAGE)
  })

  it('keeps the backend message of a 413 answered by Laravel', () => {
    const error = { response: { status: 413, data: { message: 'Ukuran data terlalu besar.' } } }

    expect(getApiErrorMessage(error, 'Gagal.')).toBe('Ukuran data terlalu besar.')
  })

  it('says the device is offline when a request fails without a connection', () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)

    expect(getApiErrorMessage({ isAxiosError: true, message: 'Network Error' }, 'Gagal.')).toBe(
      OFFLINE_MESSAGE,
    )
  })

  it('keeps the caller fallback for network errors while online', () => {
    expect(getApiErrorMessage({ isAxiosError: true, message: 'Network Error' }, 'Gagal.')).toBe(
      'Gagal.',
    )
  })

  it('explains a 413 HTML page in fetch responses too', async () => {
    const response = new Response('<html>413</html>', { status: 413 })

    expect((await responseError(response, 'Gagal mengunggah.')).message).toBe(
      PAYLOAD_TOO_LARGE_MESSAGE,
    )
  })
})

describe('notifyApiError', () => {
  beforeEach(() => {
    toast.notifyError.mockReset()
  })

  it('shows the backend message as an error toast and returns it', () => {
    const error = { response: { status: 422, data: { message: 'Jabatan ini sudah dijabat.' } } }

    expect(notifyApiError(error, 'Gagal.')).toBe('Jabatan ini sudah dijabat.')
    expect(toast.notifyError).toHaveBeenCalledWith('Jabatan ini sudah dijabat.')
  })

  it('falls back to the Indonesian message for technical errors', () => {
    expect(notifyApiError(new Error('Network Error'), 'Gagal menyimpan.')).toBe('Gagal menyimpan.')
    expect(toast.notifyError).toHaveBeenCalledWith('Gagal menyimpan.')
  })

  it.each(['inappropriate_content', 'password_change_required'])(
    'does not toast again what the api interceptor already handled (%s)',
    (code) => {
      const error = { response: { status: 422, data: { message: 'Pesan.', code } } }

      expect(notifyApiError(error, 'Gagal.')).toBe('Pesan.')
      expect(toast.notifyError).not.toHaveBeenCalled()
    },
  )
})
