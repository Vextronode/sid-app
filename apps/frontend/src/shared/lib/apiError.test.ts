import { beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => ({ notifyError: vi.fn() }))
vi.mock('./toast', () => toast)

import { notifyApiError } from './apiError'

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
