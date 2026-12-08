import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { HorizontalScrollHints } from './HorizontalScrollHints'
import { getHScrollState } from './hscroll'

// jsdom tidak menghitung tata letak: ukuran dan posisi area diisi manual.
function makeScroller({
  scrollWidth = 900,
  clientWidth = 300,
  parent = document.body,
}: { scrollWidth?: number; clientWidth?: number; parent?: HTMLElement } = {}) {
  const el = document.createElement('div')
  el.className = 'sid-operator-table-wrapper'
  el.appendChild(document.createElement('table'))

  let left = 0
  const metrics = { scrollWidth, clientWidth }

  Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => metrics.scrollWidth })
  Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => metrics.clientWidth })
  Object.defineProperty(el, 'scrollLeft', {
    configurable: true,
    get: () => left,
    set: (value: number) => {
      left = value
    },
  })
  el.getBoundingClientRect = () => DOMRect.fromRect({ x: 40, y: 100, width: 300, height: 200 })

  parent.appendChild(el)

  return { el, metrics }
}

const hint = (side: 'left' | 'right') => document.querySelector(`.sid-hscroll-hint.is-${side}`)

afterEach(() => {
  // Lepas komponen dulu, baru buang area buatan tes.
  cleanup()
  document.body.innerHTML = ''
})

describe('getHScrollState', () => {
  it('reports where a horizontal scroll area stands', () => {
    expect(getHScrollState({ scrollWidth: 300, clientWidth: 300, scrollLeft: 0 })).toBeNull()
    expect(getHScrollState({ scrollWidth: 900, clientWidth: 300, scrollLeft: 0 })).toBe('start')
    expect(getHScrollState({ scrollWidth: 900, clientWidth: 300, scrollLeft: 250 })).toBe('middle')
    expect(getHScrollState({ scrollWidth: 900, clientWidth: 300, scrollLeft: 600 })).toBe('end')
  })
})

describe('HorizontalScrollHints', () => {
  it('points right at the left end, both ways in the middle, and left at the right end', async () => {
    const { el } = makeScroller()

    render(<HorizontalScrollHints />)

    await waitFor(() => expect(hint('right')).toBeInTheDocument())
    expect(hint('left')).not.toBeInTheDocument()
    expect(el.dataset.hscroll).toBe('start')

    el.scrollLeft = 250
    fireEvent.scroll(el)

    await waitFor(() => expect(hint('left')).toBeInTheDocument())
    expect(hint('right')).toBeInTheDocument()

    el.scrollLeft = 600
    fireEvent.scroll(el)

    await waitFor(() => expect(hint('right')).not.toBeInTheDocument())
    expect(hint('left')).toBeInTheDocument()
    expect(el.dataset.hscroll).toBe('end')
  })

  it('shows nothing when the content fits', async () => {
    const { el, metrics } = makeScroller()

    render(<HorizontalScrollHints />)
    await waitFor(() => expect(hint('right')).toBeInTheDocument())

    metrics.scrollWidth = 300
    fireEvent(window, new Event('resize'))

    await waitFor(() => expect(hint('right')).not.toBeInTheDocument())
    expect(el.dataset.hscroll).toBeUndefined()
  })

  it('sits just above the popup that holds the table', async () => {
    const overlay = document.createElement('div')
    overlay.style.position = 'fixed'
    overlay.style.zIndex = '50'
    document.body.appendChild(overlay)
    makeScroller({ parent: overlay })

    render(<HorizontalScrollHints />)

    await waitFor(() => expect(hint('right')).toBeInTheDocument())
    expect((hint('right') as HTMLElement).style.zIndex).toBe('51')
  })
})
