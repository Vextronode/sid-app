import { AxiosError, AxiosHeaders } from 'axios'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'

import { currentToasts, dismissToast } from '@/shared/lib/toast'
import api, { INAPPROPRIATE_CONTENT_CODE } from './api'

function rejectWith(status: number, data: Record<string, unknown>): AxiosAdapter {
  return (config: InternalAxiosRequestConfig) =>
    Promise.reject(
      new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, null, {
        status,
        statusText: '',
        headers: {},
        config: { ...config, headers: new AxiosHeaders() },
        data,
      }),
    )
}

describe('api interceptor', () => {
  afterEach(() => {
    currentToasts().forEach((toast) => dismissToast(toast.id))
  })

  it('shows a warning toast when the backend rejects inappropriate content', async () => {
    const adapter = rejectWith(422, {
      message: 'Kata "bangsat" tidak boleh digunakan.',
      code: INAPPROPRIATE_CONTENT_CODE,
      errors: { name: ['Kata "bangsat" tidak boleh digunakan.'] },
    })

    await expect(api.post('/api/profile', { name: 'bangsat' }, { adapter })).rejects.toBeTruthy()

    expect(currentToasts()).toEqual([
      expect.objectContaining({
        tone: 'warning',
        message: 'Kata "bangsat" tidak boleh digunakan.',
      }),
    ])
  })

  it('leaves ordinary validation errors to the form', async () => {
    const adapter = rejectWith(422, {
      message: 'Nama wajib diisi.',
      errors: { name: ['Nama wajib diisi.'] },
    })

    await expect(api.post('/api/profile', {}, { adapter })).rejects.toBeTruthy()

    expect(currentToasts()).toEqual([])
  })
})
