import { HEALTH_CONDITION_CATEGORIES } from '@/features/disabilitas-penyakit/api'
import type { HealthCondition, HealthConditionRef } from '@/types'

type Props = {
  // Katalog desa (item aktif; item nonaktif hanya tampil bila sudah dipilih).
  catalog: HealthCondition[]
  // Kondisi warga saat ini, agar item nonaktif/di luar katalog tetap tampil.
  current?: HealthConditionRef[]
  value: number[]
  onChange: (ids: number[]) => void
}

/**
 * Pilihan Disabilitas & Penyakit warga: kotak centang per kategori. Tidak
 * mencentang apa pun = tidak ada kelainan.
 */
export function HealthConditionPicker({ catalog, current = [], value, onChange }: Props) {
  const selected = new Set(value)
  const options = new Map<number, HealthConditionRef & { is_active: boolean }>()

  for (const item of catalog) {
    if (item.is_active || selected.has(item.id)) options.set(item.id, item)
  }
  for (const item of current) {
    if (!options.has(item.id) && selected.has(item.id)) {
      options.set(item.id, { ...item, is_active: false })
    }
  }

  const toggle = (id: number) =>
    onChange(selected.has(id) ? value.filter((item) => item !== id) : [...value, id])

  return (
    <fieldset className="health-condition-picker">
      <legend>Disabilitas &amp; Penyakit</legend>
      {options.size === 0 ? (
        <p className="sid-admin-file-hint">Katalog Disabilitas &amp; Penyakit desa masih kosong.</p>
      ) : (
        HEALTH_CONDITION_CATEGORIES.map((category) => {
          const items = [...options.values()].filter((item) => item.category === category.value)

          if (items.length === 0) return null

          return (
            <div key={category.value} className="health-condition-picker-group">
              <span className="health-condition-picker-title">{category.label}</span>
              <div className="health-condition-picker-options">
                {items.map((item) => (
                  <label key={item.id} className="health-condition-picker-option">
                    <input
                      type="checkbox"
                      checked={selected.has(item.id)}
                      onChange={() => toggle(item.id)}
                    />
                    <span>
                      {item.name}
                      {!item.is_active && ' (nonaktif)'}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )
        })
      )}
      <p className="sid-admin-file-hint">
        {value.length === 0
          ? 'Tidak ada yang dicentang: warga tercatat tanpa kelainan.'
          : `${value.length} dipilih.`}
      </p>
    </fieldset>
  )
}
