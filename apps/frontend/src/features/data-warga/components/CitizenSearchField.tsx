import { useId } from 'react'
import { Search } from 'lucide-react'
import { CITIZEN_SEARCH_PLACEHOLDER, NIK_SEARCH_HINT } from '../nikSearch'

type CitizenSearchFieldProps = {
  value: string
  onChange: (value: string) => void
  /** Pesan pencarian NIK yang tidak bisa dilayani (nikSearchError); menggantikan petunjuk. */
  error?: string | null
}

/** Kotak "Pencarian Cepat" Data Penduduk: nama, atau NIK sesuai aturan nikSearch. */
export function CitizenSearchField({ value, onChange, error }: CitizenSearchFieldProps) {
  const noteId = useId()

  return (
    <div className="sid-operator-filter-field">
      <p>Pencarian Cepat</p>
      <div className="sid-operator-search">
        <Search size={16} />
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={CITIZEN_SEARCH_PLACEHOLDER}
          aria-label="Cari nama atau NIK warga"
          aria-describedby={noteId}
          aria-invalid={error ? true : undefined}
        />
      </div>
      {error ? (
        <small id={noteId} className="sid-operator-search-error" role="alert">
          {error}
        </small>
      ) : (
        <small id={noteId} className="sid-operator-search-hint">
          {NIK_SEARCH_HINT}
        </small>
      )}
    </div>
  )
}
