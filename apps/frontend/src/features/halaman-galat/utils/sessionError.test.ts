import { describe, expect, it } from 'vitest'

import { classifySessionError, retryDelaySeconds } from './sessionError'

describe('classifySessionError', () => {
  it('treats a request without a response as offline when the browser has no connection', () => {
    expect(classifySessionError({ message: 'Network Error' }, false)).toEqual({ kind: 'offline' })
  })

  it('treats a request without a response while online as an unreachable server', () => {
    expect(classifySessionError({ message: 'Network Error' }, true)).toEqual({
      kind: 'unavailable',
    })
  })

  it.each([429, 502, 503, 504])('maps %i to the unavailable page', (status) => {
    expect(classifySessionError({ response: { status } }, true)).toMatchObject({
      kind: 'unavailable',
      status,
    })
  })

  it('reads Retry-After in seconds (php artisan down --retry)', () => {
    const error = { response: { status: 503, headers: { 'retry-after': '120' } } }

    expect(classifySessionError(error, true)).toEqual({
      kind: 'unavailable',
      status: 503,
      retryAfter: 120,
    })
  })

  it('reads Retry-After as an HTTP date', () => {
    const at = new Date(Date.now() + 90_000).toUTCString()
    const result = classifySessionError({
      response: { status: 503, headers: { 'retry-after': at } },
    })

    expect(result?.retryAfter).toBeGreaterThanOrEqual(88)
    expect(result?.retryAfter).toBeLessThanOrEqual(91)
  })

  it('maps other 5xx responses to the server error page', () => {
    expect(classifySessionError({ response: { status: 500 } }, true)).toEqual({
      kind: 'server-error',
      status: 500,
    })
  })

  it.each([401, 403, 404, 419])('returns null for %i, which is not a server problem', (status) => {
    expect(classifySessionError({ response: { status } }, true)).toBeNull()
  })
})

describe('retryDelaySeconds', () => {
  it('waits 30 seconds by default and keeps Retry-After between 5 seconds and 5 minutes', () => {
    expect(retryDelaySeconds(undefined)).toBe(30)
    expect(retryDelaySeconds(1)).toBe(5)
    expect(retryDelaySeconds(60)).toBe(60)
    expect(retryDelaySeconds(3600)).toBe(300)
  })
})
