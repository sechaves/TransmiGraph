// ui/revealSchedule.monotono.property.test.ts — Task 4.3 (Property 2).
//
// Feature: partida-ajustes, Property 2: Monotonía y orden del calendario de
// revelado.
// **Validates: Requirements 3.2, 3.3, 3.4**
//
// Para cualquier mapa generado, `revealedStationIds(buildRevealTimes(map), t)`
// es MONÓTONO no decreciente en `t` (ninguna Estación ya revelada vuelve a
// ocultarse), los instantes respetan el ORDEN global (stage ascendente, id
// ascendente) y la COTA de elegibilidad de Etapa (k-1)*STAGE_INTERVAL (ninguna
// Estación de Etapa k aparece antes). fast-check corre numRuns = 200 (≥ 100).
//
// _Requirements: 3.2, 3.3, 3.4_

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { loadMap, type GameMap, type MapData, type ShapeType } from '../core/map'
import {
  buildRevealTimes,
  revealedStationIds,
  STAGE_INTERVAL,
} from './revealSchedule'

const SHAPES: readonly ShapeType[] = ['circle', 'square', 'triangle', 'star', 'diamond']

// Genera un mapa válido: Etapa 1 con EXACTAMENTE 3 Estaciones (|V₁| = 3) y al
// menos 2 Tipos distintos, más Estaciones adicionales en Etapas crecientes. Las
// coordenadas se separan en una rejilla para evitar Estaciones coincidentes.
const mapArbitrary = (): fc.Arbitrary<GameMap> =>
  fc
    .record({
      extraPerStage: fc.array(fc.integer({ min: 1, max: 4 }), { minLength: 0, maxLength: 5 }),
    })
    .map(({ extraPerStage }) => {
      const stations: MapData['stations'] = [
        { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
        { id: 1, x: 50, y: 0, type: 'square', stage: 1 },
        { id: 2, x: 0, y: 50, type: 'circle', stage: 1 },
      ]
      let nextId = 3
      let row = 1
      extraPerStage.forEach((count, s) => {
        const stage = s + 2
        for (let c = 0; c < count; c++) {
          stations.push({
            id: nextId,
            x: (c + 1) * 50,
            y: (row + 1) * 50,
            type: SHAPES[nextId % SHAPES.length],
            stage,
          })
          nextId++
        }
        row++
      })
      const result = loadMap({ stations })
      if (!result.ok) throw new Error(`mapa generado inválido: ${result.error.code}`)
      return result.map
    })

describe('revealSchedule (Property 2): monotonía y orden del calendario de revelado', () => {
  it('el conjunto revelado es MONÓTONO no decreciente en t', () => {
    fc.assert(
      fc.property(mapArbitrary(), (map) => {
        const times = buildRevealTimes(map)
        // Muestreo de los instantes RELEVANTES (cada revealTime y su entorno) en vez
        // de recorrer segundo a segundo: la monotonia solo cambia al cruzar un
        // revealTime, asi que detecta cualquier violacion igual que el barrido fino
        // pero en tiempo lineal (evita TestTimeoutError con mapas grandes).
        const samples = new Set<number>([0])
        for (const t of times.values()) {
          samples.add(Math.max(0, t - 0.5))
          samples.add(t)
          samples.add(t + 0.5)
        }
        let prevSize = -1
        let prev = new Set<number>()
        for (const t of [...samples].sort((a, b) => a - b)) {
          const ids = revealedStationIds(times, t)
          expect(ids.size).toBeGreaterThanOrEqual(prevSize)
          for (const id of prev) expect(ids.has(id)).toBe(true)
          prevSize = ids.size
          prev = ids
        }
      }),
      { numRuns: 200 },
    )
  })

  it('los instantes respetan el ORDEN global (stage, id) y la COTA de Etapa', () => {
    fc.assert(
      fc.property(mapArbitrary(), (map) => {
        const times = buildRevealTimes(map)
        const ordered = [...map.visibleAt(map.stageCount)].sort(
          (a, b) => a.stage - b.stage || a.id - b.id,
        )
        let prevTime = -1
        for (const s of ordered) {
          const t = times.get(s.id)!
          // Orden global: no decreciente al avanzar en (stage, id).
          expect(t).toBeGreaterThanOrEqual(prevTime)
          // Cota de elegibilidad de Etapa.
          expect(t).toBeGreaterThanOrEqual((s.stage - 1) * STAGE_INTERVAL)
          prevTime = t
        }
      }),
      { numRuns: 200 },
    )
  })
})
