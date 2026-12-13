// Satu pilihan <select>. `takenNote` diisi bila pilihan sudah terisi atau
// terpakai sehingga tidak bisa dipilih: keterangan singkat, mis. nama
// pemegangnya ('' = tanpa keterangan).
export type SelectChoice = {
  value: string
  label: string
  takenNote?: string
}

type SelectOptionsProps = {
  choices: SelectChoice[]
  // Judul grup pilihan yang sudah terisi, mis. "Sudah dijabat".
  takenLabel: string
}

/**
 * Isi <select> yang memisahkan pilihan yang sudah terisi: pilihan yang bisa
 * dipilih tampil lebih dulu, lalu grup bertanda (.sid-optgroup-taken) berisi
 * pilihan nonaktif yang diwarnai (.sid-option-taken) beserta keterangannya.
 * Urutan di tiap kelompok dipertahankan. Warna hanya dipakai browser yang
 * menggambar daftar pilihannya sendiri (Chrome, Edge, Firefox di desktop);
 * picker bawaan ponsel dan macOS tetap menampilkan judul grup dan pilihan
 * yang diburamkan.
 */
export function SelectOptions({ choices, takenLabel }: SelectOptionsProps) {
  const available = choices.filter((choice) => choice.takenNote === undefined)
  const taken = choices.filter((choice) => choice.takenNote !== undefined)

  return (
    <>
      {available.map((choice) => (
        <option key={choice.value} value={choice.value}>
          {choice.label}
        </option>
      ))}
      {taken.length > 0 && (
        <optgroup label={takenLabel} className="sid-optgroup-taken">
          {taken.map((choice) => (
            <option key={choice.value} value={choice.value} disabled className="sid-option-taken">
              {choice.takenNote ? `${choice.label} - ${choice.takenNote}` : choice.label}
            </option>
          ))}
        </optgroup>
      )}
    </>
  )
}
