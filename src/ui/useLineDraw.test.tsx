// ui/useLineDraw.test.tsx — Prueba unitaria del hook de trazado.
//
// Feature: partida-trazado. `useLineDraw(map, lines, visibleStations, onEdit)`
// traduce un gesto de arrastre con el ratón (presionar sobre una Estación
// origen → mover → soltar sobre otra Estación destino) en uno o varios
// `LineEdit`. El hook es PURO de interacción: no muta Líneas, no valida
// Avenidas y no aplica la edición (eso lo hace el Core cuando MatchView encola
// el edit).
//
// Estas pruebas conservan el contrato BÁSICO de `create` del gesto mínimo
// anterior (arrastrar de una Estación suelta a otra → un único `create`), ahora
// con la firma ampliada. El enganche tolerante y la resolución rica se cubren en
// `useLineDraw.resolve.test.ts`.

import { act, renderHook } from '@testing-library/react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import bogotaMap from '../data/bogota.json'
import { useLineDraw, type VisibleStation } from './useLineDraw'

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

// Proyección de todas las Estaciones del mapa a `{id,x,y}` (todas enganchables
// en estas pruebas). El enganche usa el Radio_de_Enganche por defecto.
function allVisible(map: GameMap): VisibleStation[] {
  return Array.from(map.stations.values()).map((s) => ({ id: s.id, x: s.x, y: s.y }))
}

// Eventos de puntero mínimos: solo nos interesa `pointerType` en el pointerdown.
const mouseDown = { pointerType: 'mouse' } as unknown as ReactPointerEvent
const touchDown = { pointerType: 'touch' } as unknown as ReactPointerEvent
const emptyEvent = {} as unknown as ReactPointerEvent

describe('useLineDraw: gesto de arrastre → LineEdit (create)', () => {
  it('emite exactamente un LineEdit { type: "create", stations: [origin, dest] }', () => {
    const map = loadBogotaMap()
    const { origin, dest } = pickTwoStations(map)
    const destStation = map.stations.get(dest)
    if (destStation === undefined) throw new Error('Estación destino inexistente.')
    const onEdit = vi.fn()

    const { result } = renderHook(() => useLineDraw(map, [], allVisible(map), onEdit))

    act(() => result.current.handlers.onStationPointerDown(origin, mouseDown))
    // Mover el cursor justo sobre el centro de la Estación destino para engancharla.
    act(() =>
      result.current.handlers.onBoardPointerMove(
        { x: destStation.x, y: destStation.y },
        emptyEvent,
      ),
    )
    act(() => result.current.handlers.onBoardPointerUp({ stationId: dest }, emptyEvent))

    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onEdit).toHaveBeenCalledWith({ type: 'create', stations: [origin, dest] })
  })

  it('cancela sin emitir si se suelta fuera de Estación (stationId null y lejos)', () => {
    const map = loadBogotaMap()
    const { origin } = pickTwoStations(map)
    const onEdit = vi.fn()

    // Sin Estaciones enganchables: nunca hay candidata.
    const { result } = renderHook(() => useLineDraw(map, [], [], onEdit))

    act(() => result.current.handlers.onStationPointerDown(origin, mouseDown))
    act(() => result.current.handlers.onBoardPointerMove({ x: 1e6, y: 1e6 }, emptyEvent))
    act(() => result.current.handlers.onBoardPointerUp({ stationId: null }, emptyEvent))

    expect(onEdit).not.toHaveBeenCalled()
    // Tras cancelar, el fantasma vuelve a `null`.
    expect(result.current.ghostPolyline).toBeNull()
  })

  it('cancela sin emitir si se suelta sobre la propia Estación de origen', () => {
    const map = loadBogotaMap()
    const { origin } = pickTwoStations(map)
    const onEdit = vi.fn()

    const { result } = renderHook(() => useLineDraw(map, [], allVisible(map), onEdit))

    act(() => result.current.handlers.onStationPointerDown(origin, mouseDown))
    act(() => result.current.handlers.onBoardPointerUp({ stationId: origin }, emptyEvent))

    expect(onEdit).not.toHaveBeenCalled()
    expect(result.current.ghostPolyline).toBeNull()
  })

  it('ghostPolyline arranca en el centro del origen y termina en el cursor', () => {
    const map = loadBogotaMap()
    const { origin } = pickTwoStations(map)
    const originStation = map.stations.get(origin)
    if (originStation === undefined) throw new Error('Estación origen inexistente.')
    const onEdit = vi.fn()

    // Sin Estaciones enganchables cerca del cursor: el fantasma es origen→cursor.
    const { result } = renderHook(() => useLineDraw(map, [], [], onEdit))

    // Antes del pointerdown no hay gesto: el fantasma es `null`.
    expect(result.current.ghostPolyline).toBeNull()

    act(() => result.current.handlers.onStationPointerDown(origin, mouseDown))
    act(() => result.current.handlers.onBoardPointerMove({ x: 1e6, y: 2e6 }, emptyEvent))

    expect(result.current.ghostPolyline).toEqual({
      points: [
        { x: originStation.x, y: originStation.y },
        { x: 1e6, y: 2e6 },
      ],
    })
  })

  it('solo ratón: un pointerdown táctil no inicia el trazado ni emite al soltar', () => {
    const map = loadBogotaMap()
    const { origin, dest } = pickTwoStations(map)
    const onEdit = vi.fn()

    const { result } = renderHook(() => useLineDraw(map, [], allVisible(map), onEdit))

    act(() => result.current.handlers.onStationPointerDown(origin, touchDown))

    // Sin gesto activo: no hay fantasma.
    expect(result.current.ghostPolyline).toBeNull()

    // Un move y un pointerup posteriores son no-ops: no emiten nada.
    act(() => result.current.handlers.onBoardPointerMove({ x: 10, y: 20 }, emptyEvent))
    act(() => result.current.handlers.onBoardPointerUp({ stationId: dest }, emptyEvent))

    expect(onEdit).not.toHaveBeenCalled()
    expect(result.current.ghostPolyline).toBeNull()
  })
})
