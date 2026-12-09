// ui/useLineDraw.test.tsx — Prueba unitaria del hook de trazado (Task 7.3, nivel A).
//
// Feature: transmigraph-partida. `useLineDraw(map, onEdit)` traduce un gesto de
// arrastre con el ratón (presionar sobre una Estación origen → mover → soltar
// sobre otra Estación destino) en un único `LineEdit` de tipo `create`, emitido
// por el callback `onEdit`. El hook es PURO de interacción: no muta Líneas, no
// valida Avenidas y no aplica la edición (eso lo hace el Core cuando MatchView
// encola el edit, Task 7.2).
//
// Estas pruebas son DETERMINISTAS y no usan `requestAnimationFrame`: ejercitan
// los `handlers` del hook directamente con `renderHook`, envolviendo en `act(...)`
// las llamadas que cambian estado. El objetivo es fijar el contrato del gesto:
//   1. emite exactamente un `{ type: 'create', stations: [origin, dest] }`,
//   2. cancela sin emitir si se suelta fuera de Estación o sobre el origen,
//   3. `ghostSegment` va del centro de la Estación origen al cursor,
//   4. el gesto es solo de ratón (táctil/lápiz no inicia el trazado).

import { act, renderHook } from '@testing-library/react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import bogotaMap from '../data/bogota.json'
import { useLineDraw } from './useLineDraw'

// Carga única del Mapa_Bogotá, igual que GamePage/MatchView (toma `.map` si `.ok`).
function loadBogotaMap(): GameMap {
  const result = loadMap(bogotaMap)
  if (!result.ok) {
    throw new Error(
      `El Mapa_Bogotá no cargó (code=${result.error.code}): ${result.error.message}`,
    )
  }
  return result.map
}

// Dos ids de Estación que EXISTEN en el mapa: origen y destino del gesto.
function pickTwoStations(map: GameMap): { origin: number; dest: number } {
  const ids = Array.from(map.stations.keys())
  if (ids.length < 2) throw new Error('El mapa necesita al menos 2 Estaciones.')
  return { origin: ids[0], dest: ids[1] }
}

// Eventos de puntero mínimos: solo nos interesa `pointerType` en el pointerdown;
// el resto de handlers ignora el evento. El cast evita construir un PointerEvent
// real de React (innecesario para el contrato del hook).
const mouseDown = { pointerType: 'mouse' } as unknown as ReactPointerEvent
const touchDown = { pointerType: 'touch' } as unknown as ReactPointerEvent
const emptyEvent = {} as unknown as ReactPointerEvent

describe('useLineDraw (Task 7.3): gesto de arrastre → LineEdit', () => {
  it('emite exactamente un LineEdit { type: "create", stations: [origin, dest] }', () => {
    const map = loadBogotaMap()
    const { origin, dest } = pickTwoStations(map)
    const onEdit = vi.fn()

    const { result } = renderHook(() => useLineDraw(map, onEdit))

    act(() => result.current.handlers.onStationPointerDown(origin, mouseDown))
    act(() => result.current.handlers.onBoardPointerMove({ x: 10, y: 20 }, emptyEvent))
    act(() => result.current.handlers.onBoardPointerUp({ stationId: dest }, emptyEvent))

    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onEdit).toHaveBeenCalledWith({ type: 'create', stations: [origin, dest] })
  })

  it('cancela sin emitir si se suelta fuera de Estación (stationId null)', () => {
    const map = loadBogotaMap()
    const { origin } = pickTwoStations(map)
    const onEdit = vi.fn()

    const { result } = renderHook(() => useLineDraw(map, onEdit))

    act(() => result.current.handlers.onStationPointerDown(origin, mouseDown))
    act(() => result.current.handlers.onBoardPointerMove({ x: 10, y: 20 }, emptyEvent))
    act(() => result.current.handlers.onBoardPointerUp({ stationId: null }, emptyEvent))

    expect(onEdit).not.toHaveBeenCalled()
    // Tras cancelar, el fantasma vuelve a `null`.
    expect(result.current.ghostSegment).toBeNull()
  })

  it('cancela sin emitir si se suelta sobre la propia Estación de origen', () => {
    const map = loadBogotaMap()
    const { origin } = pickTwoStations(map)
    const onEdit = vi.fn()

    const { result } = renderHook(() => useLineDraw(map, onEdit))

    act(() => result.current.handlers.onStationPointerDown(origin, mouseDown))
    act(() => result.current.handlers.onBoardPointerUp({ stationId: origin }, emptyEvent))

    expect(onEdit).not.toHaveBeenCalled()
    expect(result.current.ghostSegment).toBeNull()
  })

  it('ghostSegment va del centro de la Estación origen al cursor del move', () => {
    const map = loadBogotaMap()
    const { origin } = pickTwoStations(map)
    const originStation = map.stations.get(origin)
    if (originStation === undefined) throw new Error('Estación origen inexistente.')
    const onEdit = vi.fn()

    const { result } = renderHook(() => useLineDraw(map, onEdit))

    // Antes del pointerdown no hay gesto: el fantasma es `null`.
    expect(result.current.ghostSegment).toBeNull()

    act(() => result.current.handlers.onStationPointerDown(origin, mouseDown))
    act(() => result.current.handlers.onBoardPointerMove({ x: 123, y: 456 }, emptyEvent))

    expect(result.current.ghostSegment).toEqual({
      from: { x: originStation.x, y: originStation.y },
      to: { x: 123, y: 456 },
    })
  })

  it('solo ratón: un pointerdown táctil no inicia el trazado ni emite al soltar', () => {
    const map = loadBogotaMap()
    const { origin, dest } = pickTwoStations(map)
    const onEdit = vi.fn()

    const { result } = renderHook(() => useLineDraw(map, onEdit))

    act(() => result.current.handlers.onStationPointerDown(origin, touchDown))

    // Sin gesto activo: no hay fantasma.
    expect(result.current.ghostSegment).toBeNull()

    // Un move y un pointerup posteriores son no-ops: no emiten nada.
    act(() => result.current.handlers.onBoardPointerMove({ x: 10, y: 20 }, emptyEvent))
    act(() => result.current.handlers.onBoardPointerUp({ stationId: dest }, emptyEvent))

    expect(onEdit).not.toHaveBeenCalled()
    expect(result.current.ghostSegment).toBeNull()
  })
})
