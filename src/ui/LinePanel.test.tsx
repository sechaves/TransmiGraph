// ui/LinePanel.test.tsx — Pruebas de ejemplo del panel lateral de troncales.
//
// Feature: mejoras-visual (S4 + S7). Cubre tres ejemplos concretos del contrato
// presentacional de LinePanel:
//   - con `lines` vacío el contenedor raíz se oculta con `display: none`
//     (Req 4.2);
//   - al pulsar un botón de acortar se emite `onEdit` con el edit correcto para
//     cada Punta (Req 7.2, 7.3);
//   - el punto de una Línea lleva su color (Req 4.3).

import { cleanup, fireEvent, render, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Line } from '../core/expanded'
import type { BusView } from './Board'
import { LinePanel } from './LinePanel'

afterEach(cleanup)

// Línea de ejemplo con tres estaciones (≥ 2, así muestra botones de acortar).
function makeLine(overrides: Partial<Line> = {}): Line {
  return {
    id: 1,
    color: '#e4032e',
    stations: [10, 11, 12],
    closed: false,
    ...overrides,
  }
}

describe('LinePanel (mejoras-visual): panel lateral de troncales', () => {
  it('se oculta con display:none cuando no hay líneas', () => {
    const { getByTestId } = render(<LinePanel lines={[]} buses={[]} />)
    const panel = getByTestId('line-panel')
    expect(panel.style.display).toBe('none')
    // Sin líneas no hay ítems dibujados.
    expect(panel.querySelectorAll('.tg-line-panel-item').length).toBe(0)
  })

  it('NO se oculta cuando hay al menos una línea', () => {
    const { getByTestId } = render(<LinePanel lines={[makeLine()]} buses={[]} />)
    const panel = getByTestId('line-panel')
    expect(panel.style.display).not.toBe('none')
    expect(panel.querySelectorAll('.tg-line-panel-item').length).toBe(1)
  })

  it('al pulsar el botón de la cabeza emite onEdit con end="head"', () => {
    const onEdit = vi.fn()
    const line = makeLine({ id: 7 })
    const { container } = render(
      <LinePanel lines={[line]} buses={[]} onEdit={onEdit} />,
    )
    const item = container.querySelector(
      '.tg-line-panel-item[data-line-id="7"]',
    ) as HTMLElement
    const headBtn = within(item).getAllByRole('button').find(
      (b) => b.getAttribute('data-end') === 'head',
    )!
    fireEvent.click(headBtn)
    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onEdit).toHaveBeenCalledWith({ type: 'shorten', line: 7, end: 'head' })
  })

  it('al pulsar el botón de la cola emite onEdit con end="tail"', () => {
    const onEdit = vi.fn()
    const line = makeLine({ id: 3 })
    const { container } = render(
      <LinePanel lines={[line]} buses={[]} onEdit={onEdit} />,
    )
    const item = container.querySelector(
      '.tg-line-panel-item[data-line-id="3"]',
    ) as HTMLElement
    const tailBtn = within(item).getAllByRole('button').find(
      (b) => b.getAttribute('data-end') === 'tail',
    )!
    fireEvent.click(tailBtn)
    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onEdit).toHaveBeenCalledWith({ type: 'shorten', line: 3, end: 'tail' })
  })

  it('el punto de la línea lleva su color', () => {
    const line = makeLine({ id: 5, color: '#0d47a1' })
    const { container } = render(<LinePanel lines={[line]} buses={[]} />)
    const dot = container.querySelector(
      '.tg-line-panel-item[data-line-id="5"] .tg-line-panel-dot',
    ) as HTMLElement
    expect(dot).not.toBeNull()
    // jsdom normaliza el color a rgb(...); #0d47a1 → rgb(13, 71, 161).
    expect(dot.style.background).toBe('rgb(13, 71, 161)')
  })

  it('con un Bus activo el punto mide 16px; sin él, 10px', () => {
    const line = makeLine({ id: 2 })
    const bus: BusView = { id: 100, x: 0, y: 0, lineId: 2 }
    const { container, rerender } = render(
      <LinePanel lines={[line]} buses={[bus]} />,
    )
    let dot = container.querySelector(
      '.tg-line-panel-item[data-line-id="2"] .tg-line-panel-dot',
    ) as HTMLElement
    expect(dot.style.width).toBe('16px')

    rerender(<LinePanel lines={[line]} buses={[]} />)
    dot = container.querySelector(
      '.tg-line-panel-item[data-line-id="2"] .tg-line-panel-dot',
    ) as HTMLElement
    expect(dot.style.width).toBe('10px')
  })
})
