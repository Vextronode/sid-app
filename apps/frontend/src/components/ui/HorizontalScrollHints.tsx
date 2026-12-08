import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { getHScrollState, HSCROLL_SELECTOR } from './hscroll'

// Lebar penanda (bayangan + panah) di tepi area, dalam px.
const HINT_WIDTH = 36
// Area yang terlihat lebih kecil dari ini tidak diberi penanda.
const MIN_VISIBLE_WIDTH = HINT_WIDTH * 2 + 24
const MIN_VISIBLE_HEIGHT = 24

type Box = { top: number; left: number; right: number; bottom: number }

type Hint = {
  key: string
  side: 'left' | 'right'
  top: number
  height: number
  x: number
  z: number
}

function intersect(a: Box, b: Box): Box {
  return {
    top: Math.max(a.top, b.top),
    left: Math.max(a.left, b.left),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  }
}

/**
 * Bagian area yang benar-benar terlihat (dipotong layar dan induk yang
 * menyembunyikan luapan) serta z-index lapisannya. Penanda memakai z-index
 * tepat di atas lapisan itu: tampil di atas popup tempat tabelnya berada,
 * tetapi tetap tertutup menu, dialog, dan toast yang lebih tinggi.
 */
function placement(el: Element): { box: Box; z: number } | null {
  const rect = el.getBoundingClientRect()

  if (rect.width === 0 && rect.height === 0) return null

  let box = intersect(rect, {
    top: 0,
    left: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
  })
  let z = 0
  // Induk di atas elemen `position: fixed` tidak lagi memotong tampilannya.
  let escaped = false

  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    const style = window.getComputedStyle(node)

    if (!escaped && (style.overflowX !== 'visible' || style.overflowY !== 'visible')) {
      box = intersect(box, node.getBoundingClientRect())
    }

    if (style.position !== 'static' && style.zIndex !== 'auto') {
      const value = Number(style.zIndex)

      if (Number.isFinite(value)) z = value
    }

    if (style.position === 'fixed') escaped = true
  }

  if (box.right - box.left < MIN_VISIBLE_WIDTH || box.bottom - box.top < MIN_VISIBLE_HEIGHT) {
    return null
  }

  return { box, z: z + 1 }
}

function sameHints(a: Hint[], b: Hint[]) {
  return (
    a.length === b.length &&
    a.every((hint, index) => {
      const other = b[index]

      return (
        hint.key === other.key &&
        hint.top === other.top &&
        hint.height === other.height &&
        hint.x === other.x &&
        hint.z === other.z
      )
    })
  )
}

/**
 * Penanda "masih bisa digeser" untuk semua area gulir menyamping: bayangan
 * dan panah di tepi kanan bila area mentok kiri, di tepi kiri bila mentok
 * kanan, dan di kedua tepi bila di tengah. Dipasang sekali di akar aplikasi;
 * penanda hanya hiasan (aria-hidden, tidak menangkap klik), area tetap
 * digeser seperti biasa.
 */
export function HorizontalScrollHints() {
  const [hints, setHints] = useState<Hint[]>([])
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0
    let nextId = 0
    const ids = new WeakMap<Element, number>()
    const observed = new Set<Element>()

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure)
    }

    const resizeObserver =
      typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null

    function idFor(el: Element) {
      let id = ids.get(el)

      if (id === undefined) {
        id = nextId++
        ids.set(el, id)
      }

      return id
    }

    function measure() {
      frame = 0
      const next: Hint[] = []

      document.querySelectorAll<HTMLElement>(HSCROLL_SELECTOR).forEach((el) => {
        if (!observed.has(el)) {
          observed.add(el)
          resizeObserver?.observe(el)
          // Isi yang melebar (mis. baris tabel dimuat) tidak mengubah ukuran
          // area itu sendiri.
          if (el.firstElementChild) resizeObserver?.observe(el.firstElementChild)
        }

        const state = getHScrollState(el)

        // Untuk gaya tambahan dan pengujian: posisi gulir di atribut.
        if (state) el.dataset.hscroll = state
        else if (el.dataset.hscroll) delete el.dataset.hscroll

        if (!state) return

        const place = placement(el)

        if (!place) return

        const { box, z } = place
        const top = Math.round(box.top)
        const height = Math.round(box.bottom - box.top)
        const id = idFor(el)

        if (state !== 'start') {
          next.push({ key: `${id}-left`, side: 'left', top, height, x: Math.round(box.left), z })
        }

        if (state !== 'end') {
          next.push({
            key: `${id}-right`,
            side: 'right',
            top,
            height,
            x: Math.round(box.right - HINT_WIDTH),
            z,
          })
        }
      })

      observed.forEach((el) => {
        if (el.isConnected) return

        observed.delete(el)
        resizeObserver?.unobserve(el)
      })

      setHints((current) => (sameHints(current, next) ? current : next))
    }

    // Perubahan isi halaman (tabel dimuat, popup dibuka, sidebar dilipat).
    // Perubahan pada penanda sendiri diabaikan supaya tidak berputar.
    const mutationObserver = new MutationObserver((records) => {
      const own = container.current

      if (own && records.every((record) => own.contains(record.target))) return

      schedule()
    })

    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'open'],
    })

    const scrollOptions: AddEventListenerOptions = { capture: true, passive: true }

    document.addEventListener('scroll', schedule, scrollOptions)
    document.addEventListener('transitionend', schedule, true)
    window.addEventListener('resize', schedule)
    schedule()

    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      mutationObserver.disconnect()
      resizeObserver?.disconnect()
      document.removeEventListener('scroll', schedule, scrollOptions)
      document.removeEventListener('transitionend', schedule, true)
      window.removeEventListener('resize', schedule)
    }
  }, [])

  return createPortal(
    <div ref={container} className="sid-hscroll-hints" aria-hidden="true">
      {hints.map((hint) => (
        <div
          key={hint.key}
          className={`sid-hscroll-hint is-${hint.side}`}
          style={{ top: hint.top, left: hint.x, height: hint.height, zIndex: hint.z }}
        >
          <span className="sid-hscroll-hint-arrow">
            {hint.side === 'left' ? (
              <ChevronLeft size={14} strokeWidth={2.5} />
            ) : (
              <ChevronRight size={14} strokeWidth={2.5} />
            )}
          </span>
        </div>
      ))}
    </div>,
    document.body,
  )
}
