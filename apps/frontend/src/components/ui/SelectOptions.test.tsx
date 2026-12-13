import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { SelectOptions } from './SelectOptions'
import type { SelectChoice } from './SelectOptions'

const renderSelect = (choices: SelectChoice[]) =>
  render(
    <select aria-label="Jabatan" defaultValue="">
      <option value="">Pilih</option>
      <SelectOptions choices={choices} takenLabel="Sudah dijabat" />
    </select>,
  )

describe('SelectOptions', () => {
  it('lists available choices first and groups taken ones, disabled and marked', () => {
    renderSelect([
      { value: 'kepala_desa', label: 'Kepala Desa', takenNote: 'Budi' },
      { value: 'sekdes', label: 'Sekretaris Desa' },
      { value: 'kasi', label: 'Kasi Trantib', takenNote: '' },
      { value: 'kaur', label: 'Kaur Umum' },
    ])

    const select = screen.getByRole('combobox', { name: 'Jabatan' }) as HTMLSelectElement
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'Pilih',
      'Sekretaris Desa',
      'Kaur Umum',
      'Kepala Desa - Budi',
      'Kasi Trantib',
    ])

    const taken = screen.getByRole('option', { name: 'Kepala Desa - Budi' })
    expect(taken).toBeDisabled()
    expect(taken).toHaveClass('sid-option-taken')
    expect(taken.closest('optgroup')).toHaveProperty('label', 'Sudah dijabat')
    expect(taken.closest('optgroup')).toHaveClass('sid-optgroup-taken')
    // Tanpa keterangan: label saja, tetap nonaktif.
    expect(screen.getByRole('option', { name: 'Kasi Trantib' })).toBeDisabled()

    const free = screen.getByRole('option', { name: 'Sekretaris Desa' })
    expect(free).toBeEnabled()
    expect(free.closest('optgroup')).toBeNull()
  })

  it('renders no group when nothing is taken', () => {
    renderSelect([{ value: 'rt', label: 'Ketua RT' }])

    expect(document.querySelector('optgroup')).toBeNull()
    expect(screen.getByRole('option', { name: 'Ketua RT' })).toBeEnabled()
  })
})
