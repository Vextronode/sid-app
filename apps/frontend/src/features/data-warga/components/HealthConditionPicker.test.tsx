import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { HealthConditionPicker } from './HealthConditionPicker'
import type { HealthCondition } from '@/types'

const CATALOG: HealthCondition[] = [
  { id: 1, category: 'disabilitas', name: 'Disabilitas Fisik', is_active: true, sort_order: 1 },
  { id: 2, category: 'penyakit', name: 'Asma', is_active: true, sort_order: 1 },
  { id: 3, category: 'penyakit', name: 'Kusta', is_active: false, sort_order: 2 },
]

describe('HealthConditionPicker', () => {
  it('groups active items per category and hides unselected inactive ones', () => {
    render(<HealthConditionPicker catalog={CATALOG} value={[]} onChange={vi.fn()} />)

    expect(screen.getByText('Disabilitas')).toBeInTheDocument()
    expect(screen.getByText('Penyakit')).toBeInTheDocument()
    expect(screen.getByLabelText('Asma')).not.toBeChecked()
    expect(screen.queryByText(/Kusta/)).not.toBeInTheDocument()
    expect(screen.getByText(/tanpa kelainan/)).toBeInTheDocument()
  })

  it('keeps a selected inactive item visible so it is not lost on edit', () => {
    render(
      <HealthConditionPicker
        catalog={[]}
        current={[{ id: 3, category: 'penyakit', name: 'Kusta' }]}
        value={[3]}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByLabelText('Kusta (nonaktif)')).toBeChecked()
  })

  it('toggles ids', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<HealthConditionPicker catalog={CATALOG} value={[1]} onChange={onChange} />)

    await user.click(screen.getByLabelText('Asma'))
    expect(onChange).toHaveBeenLastCalledWith([1, 2])

    await user.click(screen.getByLabelText('Disabilitas Fisik'))
    expect(onChange).toHaveBeenLastCalledWith([])
  })
})
