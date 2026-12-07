// ui/LineEditor.drag.test.tsx — Pruebas RTL del Arrastre para trazar (Task 3.3,
// Req 2.1, 2.3, 2.4, 2.5, 2.6).
//
// Verifican el Modo_Arrastre con ratón del Line_Editor:
//   - Crear una Línea arrastrando de una Estación a otra (Req 2.1): aparece una
//     Línea nueva en la lista "Líneas trazadas".
//   - Cancelar al soltar fuera de una Estación (Req 2.3): no se crea ninguna.
//   - Encadenar: tras crear, seguir arrastrando desde la última Punta extiende
//     la MISMA Línea (Req 2.4): la Línea crece sin crear otra.
//   - El Modo_Clic sigue funcionando al conmutar (Req 2.5).
//
// En jsdom no existe `getScreenCTM`, así que el Board usa su fallback por
// `getBoundingClientRect` para convertir coords; la Estación destino se resuelve
// por el `target` del pointerup (se dispara sobre el elemento de esa Estación).

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import testMap from '../data/test-map.json'
import { LineEditor } from './LineEditor'

afterEach(cleanup)

function loadTestMap(): GameMap {
  const result = loadMap(testMap)
  if (!result.ok) throw new Error(`Mapa_Prueba inválido: ${result.error.message}`)
  return result.map
}

// Grupo `<g data-station-id>` de una Estación por su etiqueta accesible. El
// pointerdown se adjunta a ese grupo; el pointerup del lienzo resuelve la
// Estación por el `target`, así que lo disparamos sobre ese mismo elemento.
function stationEl(id: number): HTMLElement {
  return screen.getByLabelText(new RegExp(`^Estación ${id} `))
}

function pointer(opts: Record<string, unknown> = {}): Record<string, unknown> {
  return { pointerType: 'mouse', clientX: 0, clientY: 0, ...opts }
}

function lineCount(): number {
  const list = screen.getByLabelText('Líneas trazadas')
  return within(list).queryAllByText(/^Línea #/).length
}

describe('LineEditor · Arrastre para trazar (Task 3.3)', () => {
  it('crear una Línea arrastrando de una Estación a otra (Req 2.1)', () => {
    const map = loadTestMap()
    const { container } = render(<LineEditor map={map} />)

    // Modo_Arrastre es el modo por defecto.
    expect(screen.getByLabelText('Líneas trazadas')).toBeInTheDocument()
    expect(lineCount()).toBe(0)

    const svg = container.querySelector('svg') as SVGSVGElement

    // pointerdown sobre la Estación origen → inicia el Arrastre.
    fireEvent.pointerDown(stationEl(0), pointer())
    // pointermove sobre el lienzo → trazo fantasma (origen → cursor).
    fireEvent.pointerMove(svg, pointer({ clientX: 30, clientY: 10 }))
    expect(container.querySelector('[data-ghost-segment]')).not.toBeNull()
    // pointerup sobre OTRA Estación → crea la Línea origen→destino.
    fireEvent.pointerUp(stationEl(1), pointer())

    expect(lineCount()).toBe(1)
    // El trazo fantasma persiste listo para encadenar, pero no hay Aviso.
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('soltar fuera de una Estación cancela el Arrastre sin crear Línea (Req 2.3)', () => {
    const map = loadTestMap()
    const { container } = render(<LineEditor map={map} />)
    const svg = container.querySelector('svg') as SVGSVGElement

    fireEvent.pointerDown(stationEl(0), pointer())
    fireEvent.pointerMove(svg, pointer({ clientX: 100, clientY: 100 }))
    // pointerup sobre el lienzo (no sobre una Estación) → cancela.
    fireEvent.pointerUp(svg, pointer({ clientX: 100, clientY: 100 }))

    expect(lineCount()).toBe(0)
    // Al cancelar, el trazo fantasma se limpia.
    expect(container.querySelector('[data-ghost-segment]')).toBeNull()
  })

  it('encadenar: seguir arrastrando extiende la MISMA Línea (Req 2.4)', () => {
    const map = loadTestMap()
    const { container } = render(<LineEditor map={map} />)
    const svg = container.querySelector('svg') as SVGSVGElement

    // Primer arrastre: crea la Línea 0→1.
    fireEvent.pointerDown(stationEl(0), pointer())
    fireEvent.pointerMove(svg, pointer({ clientX: 20, clientY: 0 }))
    fireEvent.pointerUp(stationEl(1), pointer())
    expect(lineCount()).toBe(1)

    const line = screen.getByLabelText('Líneas trazadas')
    // La Línea arranca con 2 estaciones.
    expect(within(line).getByText(/^Línea #\d+ \(2/)).toBeInTheDocument()

    // Segundo arrastre encadenado desde la última Punta (1) hacia 2: extiende la
    // MISMA Línea en vez de crear otra.
    fireEvent.pointerDown(stationEl(1), pointer())
    fireEvent.pointerMove(svg, pointer({ clientX: 10, clientY: 18 }))
    fireEvent.pointerUp(stationEl(2), pointer())

    expect(lineCount()).toBe(1)
    expect(within(line).getByText(/^Línea #\d+ \(3/)).toBeInTheDocument()
  })

  it('ignora el Arrastre no-ratón (táctil fuera del MVP, Req 2.7)', () => {
    const map = loadTestMap()
    const { container } = render(<LineEditor map={map} />)

    fireEvent.pointerDown(stationEl(0), pointer({ pointerType: 'touch' }))
    fireEvent.pointerUp(stationEl(1), pointer({ pointerType: 'touch' }))

    expect(lineCount()).toBe(0)
    expect(container.querySelector('[data-ghost-segment]')).toBeNull()
  })

  it('el Modo_Clic sigue funcionando al conmutar (Req 2.5)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    // Conmutar a Modo_Clic.
    fireEvent.click(screen.getByText('Clic'))

    // Trazar por clics sucesivos y crear la Línea.
    fireEvent.click(stationEl(0))
    fireEvent.click(stationEl(1))
    fireEvent.click(screen.getByText('Crear línea'))

    expect(lineCount()).toBe(1)
  })
})
