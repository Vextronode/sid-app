import api from '@/lib/api'
import type { CollectionResponse, HealthCondition, HealthConditionCategory, Id } from '@/types'

export const HEALTH_CONDITION_CATEGORIES: { value: HealthConditionCategory; label: string }[] = [
  { value: 'disabilitas', label: 'Disabilitas' },
  { value: 'penyakit', label: 'Penyakit' },
]

export function healthConditionCategoryLabel(category: HealthConditionCategory) {
  return HEALTH_CONDITION_CATEGORIES.find((item) => item.value === category)?.label ?? category
}

type Payload = Partial<Pick<HealthCondition, 'category' | 'name' | 'is_active' | 'sort_order'>>

export function getHealthConditions({ includeInactive = false } = {}) {
  return api.get<CollectionResponse<HealthCondition>>('/api/health-conditions', {
    params: includeInactive ? { include_inactive: 1 } : {},
  })
}

export function createHealthCondition(payload: Payload) {
  return api.post('/api/health-conditions', payload)
}

export function updateHealthCondition(id: Id, payload: Payload) {
  return api.patch(`/api/health-conditions/${id}`, payload)
}

export function deleteHealthCondition(id: Id) {
  return api.delete(`/api/health-conditions/${id}`)
}
