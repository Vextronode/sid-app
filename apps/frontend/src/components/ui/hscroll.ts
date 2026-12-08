// Pembantu HorizontalScrollHints (dipisah agar file komponennya hanya
// mengekspor komponen).

// Area yang bisa digeser menyamping (tabel, tab, filter, stepper) di semua
// dashboard. Area baru cukup memakai salah satu kelas ini atau diberi
// atribut `data-hscroll-area`.
export const HSCROLL_SELECTOR = [
  '.sid-operator-table-wrapper',
  '.sid-table-wrapper',
  '.sid-wilayah-table-wrap',
  '.sid-wilayah-tabs',
  '.sid-letter-table-wrap',
  '.sid-cetak-surat-table-wrapper',
  '.sid-my-letters-filters',
  '.sid-progress-scroll',
  '.sid-stepper',
  '.sid-modal-stepper',
  '[data-hscroll-area]',
].join(', ')

export type HScrollState = 'start' | 'middle' | 'end' | null

/**
 * Posisi gulir menyamping sebuah area: `start` (mentok kiri, masih bisa ke
 * kanan), `end` (mentok kanan, masih bisa ke kiri), `middle` (bisa ke dua
 * arah), atau null bila isinya muat tanpa digeser.
 */
export function getHScrollState(
  el: Pick<Element, 'scrollLeft' | 'scrollWidth' | 'clientWidth'>,
): HScrollState {
  const max = el.scrollWidth - el.clientWidth

  if (max <= 1) return null

  const left = Math.abs(el.scrollLeft)

  if (left <= 1) return 'start'
  if (left >= max - 1) return 'end'

  return 'middle'
}
