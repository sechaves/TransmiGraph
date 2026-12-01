// ui/LineEditor.test.tsx — Pruebas RTL del Line_Editor (Task 10.2, Req 15.16, 15.2).
//
// Verifican la interacción básica delegando en `editLines`:
//   - Trazar una Línea válida la añade a la lista y actualiza el cupo.
//   - Trazar un par sin Avenida muestra el Aviso NO_AVENUE (Req 15.2, 15.16).
//   - El selector de Etapa arranca en m (Req 15.8) y la Semilla fija es visible.
//   - `onReady` eleva el estado (lines/map/stage/seed) para la Task 10.3.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import testMap from '../data/test-map.json'
import { DEFAULT_EVALUATION_SEED, LineEditor, type EvaluationState } from './LineEditor'

afterEach(cleanup)

function loadTestMap(): GameMap {
  const result = loadMap(testMap)
  if (!result.ok) throw new Error(`Mapa_Prueba inválido: ${result.error.message}`)
  return result.map
}

// Dos ids unidos por una Avenida en el Mapa_Prueba (para un trazo válido).
function anAvenue(map: GameMap): { u: number; v: number } {
  const a = map.avenues[0]
  return { u: a.u, v: a.v }
}

// Dos ids del mapa que NO están unidos por una Avenida (para forzar NO_AVENUE).
function nonAvenue(map: GameMap): { u: number; v: number } {
  const ids = [...map.stations.keys()]
  for (const u of ids) {
    for (const v of ids) {
      if (u === v) continue
      const adj = map.adjacency.get(u) ?? []
      if (!adj.some((e) => e.to === v)) return { u, v }
    }
  }
  throw new Error('El Mapa_Prueba no tiene un par sin Avenida (inesperado).')
}

function clickStation(id: number): void {
  fireEvent.click(screen.getByLabelText(new RegExp(`^Estación ${id} `)))
}

describe('LineEditor (Task 10.2)', () => {
  it('la Etapa arranca en m y la Semilla fija es visible (Req 15.8, 15.9)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    const stageInput = screen.getByLabelText('Etapa mostrada') as HTMLInputElement
    expect(Number(stageInput.value)).toBe(map.stageCount)

    const seedInput = screen.getByLabelText('Semilla de evaluación') as HTMLInputElement
    expect(Number(seedInput.value)).toBe(DEFAULT_EVALUATION_SEED)
  })

  it('trazar una Línea válida la añade a la lista (delegando en editLines)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)
    const { u, v } = anAvenue(map)

    clickStation(u)
    clickStation(v)
    fireEvent.click(screen.getByText('Crear línea'))

    const lineList = screen.getByLabelText('Líneas trazadas')
    expect(within(lineList).getByText(/Línea #/)).toBeInTheDocument()
    // No debe haber Aviso tras una edición válida.
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('trazar un par sin Avenida muestra el Aviso NO_AVENUE (Req 15.2, 15.16)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)
    const { u, v } = nonAvenue(map)

    clickStation(u)
    clickStation(v)
    fireEvent.click(screen.getByText('Crear línea'))

    const alert = screen.getByRole('alert')
    expect(alert).toHaveAttribute('data-notice-code', 'NO_AVENUE')
  })

  it('onReady eleva el estado vigente para la Task 10.3', () => {
    const map = loadTestMap()
    const onReady = vi.fn<(s: EvaluationState) => void>()
    render(<LineEditor map={map} onReady={onReady} />)

    expect(onReady).toHaveBeenCalled()
    const last = onReady.mock.calls.at(-1)?.[0]
    expect(last?.map).toBe(map)
    expect(last?.stage).toBe(map.stageCount)
    expect(last?.seed).toBe(DEFAULT_EVALUATION_SEED)
    expect(Array.isArray(last?.lines)).toBe(true)
  })
})

// Humo funcional del flujo Evaluar (Task 10.3, Req 15.5-15.7, 10.1, 18.3): al
// pulsar Evaluar se genera P con la Semilla fija, se llama a `evaluate` y el
// panel de resultado muestra Estrellas, S*, S_H, r y el nº de Pasajeros (> 0),
// y los Caminos_Óptimos se resaltan en el Board.
describe('LineEditor · botón Evaluar (Task 10.3)', () => {
  // Traza una Línea simple sobre una Avenida válida (clics + "Crear línea").
  function traceSimpleLine(map: GameMap): void {
    const { u, v } = anAvenue(map)
    clickStation(u)
    clickStation(v)
    fireEvent.click(screen.getByText('Crear línea'))
  }

  it('el panel de resultado aparece solo tras pulsar Evaluar', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    // Antes de evaluar no hay panel de resultado.
    expect(screen.queryByLabelText('Resultado de la evaluación')).toBeNull()

    traceSimpleLine(map)
    fireEvent.click(screen.getByText('Evaluar'))

    expect(screen.getByLabelText('Resultado de la evaluación')).toBeInTheDocument()
  })

  it('muestra Estrellas, S*, S_H, r y nº de Pasajeros > 0', () => {
    const map = loadTestMap()
    const { container } = render(<LineEditor map={map} />)

    traceSimpleLine(map)
    fireEvent.click(screen.getByText('Evaluar'))

    const panel = container.querySelector('[data-eval-result]')
    expect(panel).not.toBeNull()

    // Estrellas: atributo numérico 0..3.
    const stars = Number(panel?.getAttribute('data-stars'))
    expect(stars).toBeGreaterThanOrEqual(0)
    expect(stars).toBeLessThanOrEqual(3)

    // S*, S_H y r presentes en el DOM.
    expect(container.querySelector('[data-sstar]')?.textContent).toBeTruthy()
    expect(container.querySelector('[data-sh]')?.textContent).toBeTruthy()
    expect(container.querySelector('[data-r]')?.textContent).toBeTruthy()

    // Con la Etapa por defecto (m) y la Semilla fija, P no es vacío.
    const count = Number(
      container.querySelector('[data-passenger-count]')?.textContent,
    )
    expect(count).toBeGreaterThan(0)
  })

  it('resalta los Caminos_Óptimos en la capa optimal del Board', () => {
    const map = loadTestMap()
    const { container } = render(<LineEditor map={map} />)

    traceSimpleLine(map)
    fireEvent.click(screen.getByText('Evaluar'))

    // La capa optimal existe y, con una red que conecta algún Tipo, tiene al
    // menos un Camino_Óptimo dibujado (origen y destino alcanzables por H).
    const optimalLayer = container.querySelector('[data-layer="optimal"]')
    expect(optimalLayer).not.toBeNull()
    expect(
      container.querySelectorAll('[data-optimal-path]').length,
    ).toBeGreaterThan(0)
  })

  it('una edición posterior retira el resultado mostrado (debe reevaluarse)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    traceSimpleLine(map)
    fireEvent.click(screen.getByText('Evaluar'))
    expect(screen.getByLabelText('Resultado de la evaluación')).toBeInTheDocument()

    // Crear otra Línea cambia `lines`: el resultado anterior se invalida.
    traceSimpleLine(map)
    expect(screen.queryByLabelText('Resultado de la evaluación')).toBeNull()
  })
})
