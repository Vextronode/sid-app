import { useEffect, useId, useRef } from 'react'
import { Plus, X } from 'lucide-react'

import { ASSET_SUGGESTIONS } from '../utils/productiveAssets'
import type { AssetRow } from '../utils/productiveAssets'

type ProductiveAssetsFieldProps = {
  rows: AssetRow[]
  onChange: (rows: AssetRow[]) => void
  readOnly?: boolean
}

/**
 * Aset produktif survei sosio-ekonomi, satu aset per baris: jenis aset
 * (dengan saran jenis yang umum) dan keterangannya. Mode baca saja
 * menampilkan daftar teks biasa agar keterangan yang panjang tetap terbaca.
 */
export function ProductiveAssetsField({
  rows,
  onChange,
  readOnly = false,
}: ProductiveAssetsFieldProps) {
  const id = useId()
  const labelId = `${id}-label`
  const suggestionsId = `${id}-suggestions`
  const rowsRef = useRef<HTMLDivElement>(null)
  const focusNewRow = useRef(false)

  // Baris baru langsung siap diketik.
  useEffect(() => {
    if (!focusNewRow.current) return
    focusNewRow.current = false
    rowsRef.current?.querySelector<HTMLInputElement>('.sid-asset-row:last-child input')?.focus()
  }, [rows.length])

  const update = (index: number, patch: Partial<AssetRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  const remove = (index: number) => onChange(rows.filter((_, i) => i !== index))
  const add = () => {
    focusNewRow.current = true
    onChange([...rows, { jenis: '', keterangan: '' }])
  }

  return (
    <div className="sid-form-group sid-asset-field" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="sid-form-label">
        Aset Produktif
      </span>
      {!readOnly && (
        <span className="sid-asset-hint">
          Catat tiap aset terpisah, mis. jenis <em>Kendaraan</em> dengan keterangan <em>1 motor</em>
          .
        </span>
      )}

      {rows.length === 0 ? (
        <p className="sid-asset-empty">Belum ada aset produktif yang dicatat.</p>
      ) : readOnly ? (
        <dl className="sid-asset-list">
          {rows.map((row, index) => (
            <div key={index}>
              <dt>{row.jenis}</dt>
              <dd>{row.keterangan || '-'}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="sid-asset-rows" ref={rowsRef}>
          <div className="sid-asset-row sid-asset-head" aria-hidden="true">
            <span>Jenis aset</span>
            <span>Keterangan</span>
          </div>
          {rows.map((row, index) => (
            <div className="sid-asset-row" key={index}>
              <input
                className="sid-form-input sid-asset-type"
                list={suggestionsId}
                value={row.jenis}
                onChange={(event) => update(index, { jenis: event.target.value })}
                placeholder="Pilih atau ketik jenis"
                aria-label={`Jenis aset ${index + 1}`}
              />
              <input
                className="sid-form-input sid-asset-detail"
                value={row.keterangan}
                onChange={(event) => update(index, { keterangan: event.target.value })}
                placeholder="Keterangan, mis. 1 motor"
                aria-label={`Keterangan aset ${index + 1}`}
              />
              <button
                type="button"
                className="sid-operator-action delete sid-asset-remove"
                title="Hapus aset"
                aria-label={`Hapus aset ${index + 1}`}
                onClick={() => remove(index)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}

      {!readOnly && (
        <>
          <button type="button" className="sid-asset-add" onClick={add}>
            <Plus size={16} aria-hidden="true" />
            Tambah aset
          </button>
          <datalist id={suggestionsId}>
            {ASSET_SUGGESTIONS.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        </>
      )}
    </div>
  )
}
