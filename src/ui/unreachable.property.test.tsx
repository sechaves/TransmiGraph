// ui/unreachable.property.test.tsx — Pruebas de propiedad de la detección de
// Estaciones_Inalcanzables (Task 6.2, Req 6.1, 6.2, 6.4).
//
// Feature: transmigraph-ux, Property 8: Las estaciones inalcanzables son
//   exactamente las de tipo destino no alcanzable.
// Feature: transmigraph-ux, Property 9: El recuento de pasajeros inalcanzables
//   es exacto.
//
// La detección vive en el helper PURO `computeUnreachable` (src/ui/unreachable.ts),
// que delega la matemática en `playerDistToType` del core. Aquí se prueba contra
// una definición de referencia calculada directamente con `playerDistToType`:
//
//   - Property 8: `stationIds` == { origin de p | p ∈ P y d_H(origin,type)=∞ }.
//   - Property 9: `passengerCount` == #{ p ∈ P | d_H(p.origin, p.type) = ∞ }.
//
// GENERACIÓN. Reusa `arbitraryValidMap` (core/testing/arbitraries) para mapas
// válidos; construye Líneas como caminatas por Avenidas reales (mismo patrón que
// expanded.property.test) y Pasajeros SINTÉTICOS con (origin, type) tomados del
// mapa (origin de cualquier Estación; type de cualquier Tipo). Se cubren a
// propósito los dos extremos del espacio:
//   - RED VACÍA (0 Líneas): todo viaje es inalcanzable (todo origin ∈ stationIds,
//     count == |P|).
//   - RED QUE CONECTA ALGO (≥1 Línea): mezcla de alcanzables e inalcanzables.
//
// jsdom + fast-check con numRuns ≥ 100.

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { loadMap, type GameMap, type MapData, type ShapeType } from '../core/map'
import { playerDistToType, type Line } from '../core/expanded'
import type { Passenger } from '../core/passengers'
import { arbitraryValidMap } from '../core/testing/arbitraries'
import { computeUnreachable } from './unreachable'

const SHAPE_TYPES: readonly ShapeType[] = ['circle', 'square', 'triangle', 'star', 'diamond']
const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const

// Construye una Línea como caminata por Avenidas reales (grafo completo: todo
// par de Estaciones distintas es Avenida), evitando repetir la anterior.
function buildLine(
  map: GameMap,
  id: number,
  startSeed: number,
  stepSeeds: readonly number[],
): Line {
  const ids = [...map.stations.keys()]
  const start = ids[startSeed % ids.length]
  const stations: number[] = [start]
  let prev = -1
  let current = start
  for (const seed of stepSeeds) {
    const neighbors = map.adjacency.get(current) ?? []
    const candidates = neighbors.map((e) => e.to).filter((to) => to !== prev)
    if (candidates.length === 0) break
    const next = candidates[seed % candidates.length]
    stations.push(next)
    prev = current
    current = next
  }
  return { id, color: COLORS[id % COLORS.length], stations, closed: false }
}

interface CaseSpec {
  data: MapData
  lineSpecs: { startSeed: number; stepSeeds: number[] }[]
  paxSpecs: { originSeed: number; typeSeed: number }[]
}

// Caso: mapa válido + 0..3 Líneas (0 => red vacía) + 1..8 Pasajeros sintéticos.
const caseArb: fc.Arbitrary<CaseSpec> = arbitraryValidMap({
  minStations: 4,
  maxStations: 10,
  maxStages: 3,
}).chain((data) =>
  fc.record({
    data: fc.constant(data),
    lineSpecs: fc.array(
      fc.record({
        startSeed: fc.nat({ max: 10_000 }),
        stepSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: 0, maxLength: 6 }),
      }),
      { minLength: 0, maxLength: 3 },
    ),
    paxSpecs: fc.array(
      fc.record({
        originSeed: fc.nat({ max: 10_000 }),
        typeSeed: fc.nat({ max: 10_000 }),
      }),
      { minLength: 1, maxLength: 8 },
    ),
  }),
)

// Materializa un caso en (map, lines, passengers). Los Pasajeros usan un origin
// real del mapa y un Tipo cualquiera (incluso igual al del origen: no afecta a
// la propiedad, que solo compara contra la MISMA definición de referencia).
function materialize(spec: CaseSpec): {
  map: GameMap
  lines: Line[]
  passengers: Passenger[]
} {
  const loaded = loadMap(spec.data)
  expect(loaded.ok).toBe(true)
  if (!loaded.ok) throw new Error('mapa inválido inesperado')
  const map = loaded.map
  const lines = spec.lineSpecs.map((s, i) => buildLine(map, i, s.startSeed, s.stepSeeds))
  const stationIds = [...map.stations.keys()]
  const passengers: Passenger[] = spec.paxSpecs.map((p, i) => ({
    id: i,
    origin: stationIds[p.originSeed % stationIds.length],
    type: SHAPE_TYPES[p.typeSeed % SHAPE_TYPES.length],
    appearsAt: 0,
  }))
  return { map, lines, passengers }
}

// Definición de referencia (independiente del helper): usa directamente
// `playerDistToType` del core para decidir qué orígenes y cuántos Pasajeros son
// inalcanzables.
function reference(
  passengers: readonly Passenger[],
  map: GameMap,
  lines: readonly Line[],
): { stationIds: number[]; passengerCount: number } {
  const stations = new Set<number>()
  let count = 0
  for (const p of passengers) {
    if (!Number.isFinite(playerDistToType(lines, map, p.origin, p.type))) {
      stations.add(p.origin)
      count++
    }
  }
  return { stationIds: [...stations].sort((a, b) => a - b), passengerCount: count }
}

describe('Property 8: inalcanzables = orígenes con tipo destino no alcanzable (Task 6.2) — Validates: Requirements 6.1, 6.4', () => {
  it('stationIds coincide exactamente con la definición de referencia', () => {
    fc.assert(
      fc.property(caseArb, (spec) => {
        const { map, lines, passengers } = materialize(spec)
        const got = computeUnreachable(passengers, map, lines)
        const ref = reference(passengers, map, lines)
        // Conjunto exacto (ambos ordenados ascendentemente y sin duplicados).
        expect(got.stationIds).toEqual(ref.stationIds)

        // Caracterización "si y solo si": una Estación está en el conjunto
        // SÓLO SI existe un Pasajero con ese origen y d_H = ∞.
        const originSet = new Set(got.stationIds)
        for (const id of originSet) {
          const hasUnreachablePax = passengers.some(
            (p) =>
              p.origin === id &&
              !Number.isFinite(playerDistToType(lines, map, p.origin, p.type)),
          )
          expect(hasUnreachablePax).toBe(true)
        }
        // Y toda Estación con un Pasajero inalcanzable está en el conjunto.
        for (const p of passengers) {
          if (!Number.isFinite(playerDistToType(lines, map, p.origin, p.type))) {
            expect(originSet.has(p.origin)).toBe(true)
          }
        }
      }),
      { numRuns: 120 },
    )
  }, 60_000)

  it('red vacía (0 Líneas): todos los orígenes son inalcanzables (Req 6.1)', () => {
    fc.assert(
      fc.property(caseArb, (spec) => {
        const { map, passengers } = materialize(spec)
        const got = computeUnreachable(passengers, map, [])
        const expectedOrigins = [...new Set(passengers.map((p) => p.origin))].sort(
          (a, b) => a - b,
        )
        expect(got.stationIds).toEqual(expectedOrigins)
        expect(got.passengerCount).toBe(passengers.length)
      }),
      { numRuns: 100 },
    )
  }, 30_000)
})

describe('Property 9: el recuento de pasajeros inalcanzables es exacto (Task 6.2) — Validates: Requirements 6.2', () => {
  it('passengerCount == nº de Pasajeros de P con d_H = ∞', () => {
    fc.assert(
      fc.property(caseArb, (spec) => {
        const { map, lines, passengers } = materialize(spec)
        const got = computeUnreachable(passengers, map, lines)
        const ref = reference(passengers, map, lines)
        expect(got.passengerCount).toBe(ref.passengerCount)
        // El recuento nunca excede el total y es ≥ 0.
        expect(got.passengerCount).toBeGreaterThanOrEqual(0)
        expect(got.passengerCount).toBeLessThanOrEqual(passengers.length)
      }),
      { numRuns: 120 },
    )
  }, 60_000)
})
