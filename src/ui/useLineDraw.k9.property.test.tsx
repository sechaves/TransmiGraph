// ui/useLineDraw.k9.property.test.tsx — Pruebas de K9 (feature mejoras-core,
// Tareas 14.1 y 14.2): deshacer segmento al retroceder el cursor y cancelar el
// gesto al volver al origen con el chain vacío.
//
// **Property 5: Pop al retroceder en onBoardPointerMove** — **Validates: Requirements 9.1**
//
// Para CUALQUIER chain de longitud ≥ 2, si el cursor vuelve a la Estación
// penúltima del chain, `onBoardPointerMove` elimina el último elemento (pop):
// el chain resultante tiene longitud n − 1 y no termina en la candidata.
//
// El hook es de interacción; se prueba con `renderHook` llamando a sus handlers
// con coordenadas de Estaciones reales del Mapa_Bogotá (centros bien separados,
// así que mover el cursor al centro de una Estación la engancha de forma
// determinista). El chain resultante se OBSERVA a través del `create` que se
// emite al soltar: `create.stations === [origen, ...chainFinal]`.
//
// _Requirements: 9.1, 9.2, 9.3_

import fc from 'fast-check'
import { act, renderHook } from '@testing-library/react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import bogotaMap from '../data/bogota.json'
import { useLineDraw, type VisibleStation } from './useLineDraw'

function loadBogotaMap(): GameMap {
  const result = loadMap(bogotaMap)
  if (!result.ok) throw new Error(result.error.message)
  return result.map
}

function allVisible(map: GameMap): VisibleStation[] {
  return Array.from(map.stations.values()).map((s) => ({ id: s.id, x: s.x, y: s.y }))
}

const mouseDown = { pointerType: 'mouse' } as unknown as ReactPointerEvent
const emptyEvent = {} as unknown as ReactPointerEvent

// Centro de una Estación por id.
function center(map: GameMap, id: number): { x: number; y: number } {
  const s = map.stations.get(id)
  if (s === undefined) throw new Error(`Estación ${id} inexistente`)
  return { x: s.x, y: s.y }
}

describe('Property 5: Pop al retroceder en onBoardPointerMove (mejoras-core) — Validates: Requirements 9.1', () => {
  it('volver a la penúltima Estación del chain lo acorta en 1 (pop)', () => {
    const map = loadBogotaMap()
    const visible = allVisible(map)
    const ids = Array.from(map.stations.keys())

    fc.assert(
      fc.property(
        // Un camino de Estaciones DISTINTAS de longitud ≥ 3: origen + chain ≥ 2.
        fc.uniqueArray(fc.integer({ min: 0, max: ids.length - 1 }), {
          minLength: 3,
          maxLength: 6,
        }),
        (idxPath) => {
          const path = idxPath.map((i) => ids[i])
          const origin = path[0]
          const chainTargets = path.slice(1) // longitud ≥ 2

          const onEdit = vi.fn()
          const { result } = renderHook(() => useLineDraw(map, [], visible, onEdit))

          act(() => result.current.handlers.onStationPointerDown(origin, mouseDown))
          // Construye el chain moviendo por cada objetivo en orden.
          for (const id of chainTargets) {
            act(() => result.current.handlers.onBoardPointerMove(center(map, id), emptyEvent))
          }
          // Retrocede a la penúltima del chain (chainTargets[n-2]).
          const penultimate = chainTargets[chainTargets.length - 2]
          act(() => result.current.handlers.onBoardPointerMove(center(map, penultimate), emptyEvent))

          // Suelta anclando a la penúltima (cursor ya está allí): el create emitido
          // refleja el chain tras el pop.
          act(() => result.current.handlers.onBoardPointerUp({ stationId: penultimate }, emptyEvent))

          expect(onEdit).toHaveBeenCalledTimes(1)
          const edit = onEdit.mock.calls[0][0]
          expect(edit.type).toBe('create')
          // chain tras el pop = chainTargets sin el último → stations = [origen, ...eso].
          const expectedChain = chainTargets.slice(0, -1)
          expect(edit.stations).toEqual([origin, ...expectedChain])
          // No termina en la candidata de retroceso de forma duplicada.
          expect(edit.stations[edit.stations.length - 1]).toBe(penultimate)
        },
      ),
      { numRuns: 150 },
    )
  })
})

describe('K9 — cancelOnUp (mejoras-core, Tarea 14.2) — Validates: Requirements 9.2, 9.3', () => {
  it('volver al origen con el chain vacío cancela: soltar no emite ningún edit', () => {
    const map = loadBogotaMap()
    const visible = allVisible(map)
    const ids = Array.from(map.stations.keys())
    const origin = ids[0]

    const onEdit = vi.fn()
    const { result } = renderHook(() => useLineDraw(map, [], visible, onEdit))

    act(() => result.current.handlers.onStationPointerDown(origin, mouseDown))
    // Mover el cursor de vuelta al propio origen con el chain vacío → cancelOnUp.
    act(() => result.current.handlers.onBoardPointerMove(center(map, origin), emptyEvent))
    act(() => result.current.handlers.onBoardPointerUp({ stationId: origin }, emptyEvent))

    expect(onEdit).not.toHaveBeenCalled()
    // El gesto quedó limpio (sin fantasma).
    expect(result.current.ghostPolyline).toBeNull()
  })
})
