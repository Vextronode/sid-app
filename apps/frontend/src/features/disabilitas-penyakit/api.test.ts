import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}))

vi.mock('@/lib/api', () => ({ default: api }))

import {
  createHealthCondition,
  deleteHealthCondition,
  getHealthConditions,
  healthConditionCategoryLabel,
  updateHealthCondition,
} from './api'

describe('health condition API', () => {
  beforeEach(() => vi.clearAllMocks())

  it('uses the health condition catalogue endpoints', () => {
    getHealthConditions()
    getHealthConditions({ includeInactive: true })
    createHealthCondition({ category: 'penyakit', name: 'Asma' })
    updateHealthCondition(3, { is_active: false })
    deleteHealthCondition(3)

    expect(api.get).toHaveBeenNthCalledWith(1, '/api/health-conditions', { params: {} })
    expect(api.get).toHaveBeenNthCalledWith(2, '/api/health-conditions', {
      params: { include_inactive: 1 },
    })
    expect(api.post).toHaveBeenCalledWith('/api/health-conditions', {
      category: 'penyakit',
      name: 'Asma',
    })
    expect(api.patch).toHaveBeenCalledWith('/api/health-conditions/3', { is_active: false })
    expect(api.delete).toHaveBeenCalledWith('/api/health-conditions/3')
  })

  it('labels the categories', () => {
    expect(healthConditionCategoryLabel('disabilitas')).toBe('Disabilitas')
    expect(healthConditionCategoryLabel('penyakit')).toBe('Penyakit')
  })
})
