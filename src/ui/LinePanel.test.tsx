// ui/LinePanel.test.tsx — Pruebas de ejemplo del panel lateral de troncales.
//
// Feature: mejoras-visual (S4, rediseño "solo punticos"). Cubre el contrato
// presentacional de LinePanel:
//   - SIEMPRE muestra las 10 troncales (un puntico por color de la paleta),
//     tanto si hay líneas como si no (Req 4.1);
//   - cada puntico lleva el color fijo de su troncal (id → LINE_COLORS);
//   - una troncal EN USO (existe una Línea con ese id) marca `data-in-use` y
//     muestra el número de Estaciones dentro del punto (Req 4.3);
//   - una troncal SIN usar no muestra número.

import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Line } from '../core/expanded'
import type { BusView } from './Board'
import { LinePanel } from './LinePanel'
import { LINE_COLORS, MAX_LINES } from '../core/lines'

afterEach(cleanup)

function makeLine(overrides: Partial<Line> = {}): Line {
  return { id: 0, color: LINE_COLORS[0], stations: [10, 11, 12], closed: false, ...overrides }
}

describe('LinePanel (mejoras-visual): panel lateral de troncales', () => {
  it('muestra SIEMPRE las 10 troncales, aun sin líneas', () => {
    const { getByTestId } = render(<LinePanel lines={[]} buses={[]} />)
    const panel = getByTestId('line-panel')
    expect(panel.querySelectorAll('.tg-line-panel-item').length).toBe(MAX_LINES)
    // Ninguna en uso: ningún número dibujado.
    expect(panel.querySelectorAll('.tg-line-panel-num').length).toBe(0)
  })

  it('cada puntico lleva el color fijo de su troncal', () => {
    const { container } = render(<LinePanel lines={[]} buses={[]} />)
    for (let id = 0; id < MAX_LINES; id++) {
      const dot = container.querySelector(
        `.tg-line-panel-item[data-line-id="${id}"] .tg-line-panel-dot`,
      ) as HTMLElement
      expect(dot).not.toBeNull()
      // El color se fija por id (LINE_COLORS[id]); jsdom lo normaliza a rgb(...).
      const hex = LINE_COLORS[id % LINE_COLORS.length]
      expect(dot.style.background).toBe(hexToRgb(hex))
    }
  })

  it('una troncal en uso marca data-in-use y muestra el nº de estaciones dentro', () => {
    const line = makeLine({ id: 2, stations: [10, 11, 12, 13] }) // 4 estaciones
    const { container } = render(<LinePanel lines={[line]} buses={[]} />)
    const item = container.querySelector(
      '.tg-line-panel-item[data-line-id="2"]',
    ) as HTMLElement
    expect(item.getAttribute('data-in-use')).toBe('true')
    const num = item.querySelector('.tg-line-panel-num') as HTMLElement
    expect(num).not.toBeNull()
    expect(num.textContent).toBe('4')
    // Una troncal NO usada (otro id) no tiene número.
    const idle = container.querySelector(
      '.tg-line-panel-item[data-line-id="5"]',
    ) as HTMLElement
    expect(idle.getAttribute('data-in-use')).toBe('false')
    expect(idle.querySelector('.tg-line-panel-num')).toBeNull()
  })

  it('marca data-active cuando la troncal tiene un Bus en pantalla', () => {
    const line = makeLine({ id: 1 })
    const bus: BusView = { id: 100, x: 0, y: 0, lineId: 1 }
    const { container } = render(<LinePanel lines={[line]} buses={[bus]} />)
    const item = container.querySelector(
      '.tg-line-panel-item[data-line-id="1"]',
    ) as HTMLElement
    expect(item.getAttribute('data-active')).toBe('true')
  })
})

// =============================================================================
// Fase 2 (edicion-partida): selección de línea y acciones borrar/acortar.
// =============================================================================
describe('LinePanel (edicion-partida, Fase 2): selección y acciones', () => {
  it('sin onSelectLine NO hay botones de selección (panel presentacional puro)', () => {
    const { container } = render(<LinePanel lines={[makeLine({ id: 0 })]} buses={[]} />)
    expect(container.querySelector('[data-select-line]')).toBeNull()
    expect(container.querySelector('[data-testid="line-actions"]')).toBeNull()
  })

  it('con onSelectLine, las troncales EN USO son botones pulsables; pulsar invoca con su id', () => {
    const onSelect = vi.fn()
    const { container } = render(
      <LinePanel
        lines={[makeLine({ id: 2 })]}
        buses={[]}
        selectedLineId={null}
        onSelectLine={onSelect}
      />,
    )
    // La troncal en uso (id 2) tiene botón; una sin usar (id 5) no.
    const btn = container.querySelector('[data-select-line="2"]') as HTMLButtonElement
    expect(btn).not.toBeNull()
    expect(container.querySelector('[data-select-line="5"]')).toBeNull()
    fireEvent.click(btn)
    expect(onSelect).toHaveBeenCalledWith(2)
  })

  it('pulsar la troncal ya seleccionada la deselecciona (invoca con null)', () => {
    const onSelect = vi.fn()
    const { container } = render(
      <LinePanel
        lines={[makeLine({ id: 2 })]}
        buses={[]}
        selectedLineId={2}
        onSelectLine={onSelect}
      />,
    )
    const btn = container.querySelector('[data-select-line="2"]') as HTMLButtonElement
    expect(btn.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(btn)
    expect(onSelect).toHaveBeenCalledWith(null)
  })

  it('al seleccionar una línea muestra las acciones borrar/acortar y las cablea', () => {
    const onDelete = vi.fn()
    const onShorten = vi.fn()
    const { container, getByTestId } = render(
      <LinePanel
        lines={[makeLine({ id: 3, stations: [10, 11, 12, 13] })]}
        buses={[]}
        selectedLineId={3}
        onSelectLine={vi.fn()}
        onDeleteLine={onDelete}
        onShortenLine={onShorten}
      />,
    )
    const actions = getByTestId('line-actions')
    expect(actions.getAttribute('data-line-id')).toBe('3')

    fireEvent.click(container.querySelector('[data-shorten-head]') as HTMLButtonElement)
    expect(onShorten).toHaveBeenCalledWith(3, 'head')

    fireEvent.click(container.querySelector('[data-shorten-tail]') as HTMLButtonElement)
    expect(onShorten).toHaveBeenCalledWith(3, 'tail')

    fireEvent.click(container.querySelector('[data-delete-line]') as HTMLButtonElement)
    expect(onDelete).toHaveBeenCalledWith(3)
  })

  it('sin selección activa no se muestran acciones', () => {
    const { container } = render(
      <LinePanel
        lines={[makeLine({ id: 0 })]}
        buses={[]}
        selectedLineId={null}
        onSelectLine={vi.fn()}
        onDeleteLine={vi.fn()}
        onShortenLine={vi.fn()}
      />,
    )
    expect(container.querySelector('[data-testid="line-actions"]')).toBeNull()
  })

  it('una línea en retirada marca el item y deshabilita sus acciones', () => {
    const { container, getByTestId } = render(
      <LinePanel
        lines={[makeLine({ id: 1 })]}
        buses={[]}
        selectedLineId={1}
        onSelectLine={vi.fn()}
        onDeleteLine={vi.fn()}
        onShortenLine={vi.fn()}
        retiringLineIds={[1]}
      />,
    )
    const item = container.querySelector(
      '.tg-line-panel-item[data-line-id="1"]',
    ) as HTMLElement
    expect(item.getAttribute('data-retiring')).toBe('true')
    const actions = getByTestId('line-actions')
    const buttons = actions.querySelectorAll('button')
    for (const b of buttons) expect((b as HTMLButtonElement).disabled).toBe(true)
  })
})

// #rrggbb → "rgb(r, g, b)" (como normaliza jsdom el style.background).
function hexToRgb(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgb(${r}, ${g}, ${b})`
}
