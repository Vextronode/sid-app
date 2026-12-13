import { fireEvent, render, screen } from '@testing-library/react'
import { useForm, useWatch } from 'react-hook-form'
import { describe, expect, it } from 'vitest'

import { RepeaterField } from './RepeaterField'
import { partialFixture } from '@/test/fixtures'
import type { ApplicantFamilyMember, SuratField, SuratFormValues } from '../types'

const field = partialFixture<SuratField>({
  name: 'anak',
  label: 'Anak',
  type: 'repeater',
  required: true,
  max: 2,
  itemLabel: 'anak',
  fields: [
    { name: 'nama', label: 'Nama Anak', type: 'text', required: true, options: [] },
    {
      name: 'warga',
      label: 'Kewarganegaraan',
      type: 'select',
      required: true,
      options: [
        { value: 'wni', label: 'WNI' },
        { value: 'wna', label: 'WNA' },
      ],
    },
    {
      name: 'paspor',
      label: 'Nomor Paspor',
      type: 'text',
      required: true,
      options: [],
      visibleWhen: { field: 'warga', equals: 'wna' },
    },
  ],
})

function Harness() {
  const { control, register } = useForm<SuratFormValues>({ defaultValues: { anak: [{}] } })
  const rows = useWatch({ control, name: 'anak' }) as SuratFormValues[]

  return (
    <RepeaterField field={field} control={control} register={register} rows={rows} errors={{}} />
  )
}

describe('RepeaterField', () => {
  it('adds and removes rows within the limits', () => {
    render(<Harness />)

    // Baris minimal (required) tidak dapat dihapus.
    expect(screen.getByText('Anak ke-1')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Hapus anak/ })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Tambah anak/ }))
    expect(screen.getByText('Anak ke-2')).toBeTruthy()
    // Batas maksimal tercapai.
    expect(screen.queryByRole('button', { name: /Tambah anak/ })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Hapus anak ke-2' }))
    expect(screen.queryByText('Anak ke-2')).toBeNull()
  })

  it('shows a conditional sub-field only for the row that meets it', () => {
    render(<Harness />)

    expect(screen.queryByLabelText(/Nomor Paspor/)).toBeNull()
    fireEvent.change(screen.getByLabelText(/Kewarganegaraan/), { target: { value: 'wna' } })
    expect(screen.getByLabelText(/Nomor Paspor/)).toBeTruthy()
  })

  describe('choices already used elsewhere', () => {
    const familyField = partialFixture<SuratField>({
      name: 'susunan_baru',
      label: 'Anggota',
      type: 'repeater',
      required: true,
      max: 3,
      itemLabel: 'anggota',
      oneHead: { column: 'shdk', with: 'shdk_pasangan' },
      fields: [
        {
          name: 'anggota',
          label: 'Anggota Keluarga',
          type: 'family_member',
          required: true,
          options: [],
        },
        {
          name: 'shdk',
          label: 'Hubungan dalam KK Baru',
          type: 'select',
          required: true,
          options: [
            { value: 'kepala_keluarga', label: 'Kepala Keluarga' },
            { value: 'anak', label: 'Anak' },
          ],
        },
      ],
    })
    const familyMembers = partialFixture<ApplicantFamilyMember[]>([
      { id: 'c-1', name: 'Engkos', family_role_label: 'Kepala Keluarga' },
      { id: 'c-2', name: 'Asti', family_role_label: 'Anak' },
    ])

    function FamilyHarness({
      rows: defaultRows,
      answers,
    }: {
      rows: SuratFormValues[]
      answers?: SuratFormValues
    }) {
      const { control, register } = useForm<SuratFormValues>({
        defaultValues: { susunan_baru: defaultRows },
      })
      const rows = useWatch({ control, name: 'susunan_baru' }) as SuratFormValues[]

      return (
        <RepeaterField
          field={familyField}
          control={control}
          register={register}
          rows={rows}
          errors={{}}
          catalogs={{ familyMembers, occupations: [] }}
          answers={answers}
          headWithLabel="Hubungan Pasangan dalam KK Baru"
        />
      )
    }

    const select = (row: number, column: string) =>
      document.getElementById(`susunan_baru.${row}.${column}`) as HTMLSelectElement
    const texts = (element: HTMLSelectElement) =>
      [...element.options].map((option) => option.textContent)
    const option = (element: HTMLSelectElement, value: string) =>
      [...element.options].find((item) => item.value === value) as HTMLOptionElement

    it('marks the member and the Kepala Keluarga chosen in another row, after the free ones', () => {
      render(<FamilyHarness rows={[{ anggota: 'c-1', shdk: 'kepala_keluarga' }, {}]} />)

      expect(texts(select(1, 'anggota'))).toEqual([
        'Pilih anggota keluarga...',
        'Asti (Anak)',
        'Engkos (Kepala Keluarga) - Anggota ke-1',
      ])
      const member = option(select(1, 'anggota'), 'c-1')
      expect(member).toBeDisabled()
      expect(member).toHaveClass('sid-option-taken')
      expect(member.closest('optgroup')).toHaveAttribute('label', 'Sudah dipilih di baris lain')

      expect(texts(select(1, 'shdk'))).toEqual([
        'Pilih...',
        'Anak',
        'Kepala Keluarga - Anggota ke-1',
      ])
      const head = option(select(1, 'shdk'), 'kepala_keluarga')
      expect(head).toBeDisabled()
      expect(head.closest('optgroup')).toHaveAttribute('label', 'Sudah dipilih')

      // Baris pertama tetap bisa memilih anggota dan Kepala Keluarganya sendiri.
      expect(option(select(0, 'anggota'), 'c-1')).toBeEnabled()
      expect(option(select(0, 'shdk'), 'kepala_keluarga')).toBeEnabled()
    })

    it('marks Kepala Keluarga that the partner field already holds', () => {
      render(<FamilyHarness rows={[{}]} answers={{ shdk_pasangan: 'kepala_keluarga' }} />)

      const head = option(select(0, 'shdk'), 'kepala_keluarga')
      expect(head).toBeDisabled()
      expect(head).toHaveTextContent('Kepala Keluarga - Hubungan Pasangan dalam KK Baru')
    })
  })
})
