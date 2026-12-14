// Pruebas del revelado progresivo estación-por-estación (helper puro).
import { describe, it, expect } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import { buildRevealTimes, revealedStationIds, STAGE_INTERVAL } from './revealSchedule'

// Mapa de prueba: Etapa 1 con 3 Estaciones (2 tipos) y Etapa 2 con 2 Estaciones.
function testMap(): GameMap {
  const data = {
    stations: [
      { id: 0, x: 0, y: 0, type: 'circle', stage: 1 },
      { id: 1, x: 10, y: 0, type: 'square', stage: 1 },
      { id: 2, x: 0, y: 10, type: 'circle', stage: 1 },
      { id: 3, x: 10, y: 10, type: 'triangle', stage: 2 },
      { id: 4, x: 20, y: 10, type: 'star', stage: 2 },
    ],
  }
  const result = loadMap(data)
  if (!result.ok) throw new Error('mapa de prueba inválido')
  return result.map
}

describe('revealSchedule', () => {
  it('la Etapa 1 se revela entera en t = 0', () => {
    const times = buildRevealTimes(testMap())
    expect(times.get(0)).toBe(0)
    expect(times.get(1)).toBe(0)
    expect(times.get(2)).toBe(0)
    const revealed = revealedStationIds(times, 0)
    expect(revealed.has(0)).toBe(true)
    expect(revealed.has(1)).toBe(true)
    expect(revealed.has(2)).toBe(true)
    // Las de la Etapa 2 aún no aparecen en t = 0.
    expect(revealed.has(3)).toBe(false)
    expect(revealed.has(4)).toBe(false)
  })

  it('las Estaciones siguientes aparecen de a una por orden global (stage, id)', () => {
    const times = buildRevealTimes(testMap())
    // Orden global: g=0,1,2 (Etapa 1) y g=3 (id 3), g=4 (id 4) en Etapa 2.
    // revealTime = max((k-1)*STAGE_INTERVAL, (g-2)*INTERVALO_REVELADO).
    // Con INTERVALO_REVELADO = 6.4: g=3 → max(7, 1*6.4=6.4) = 7 (manda el piso
    // de Etapa); g=4 → max(7, 2*6.4=12.8) = 12.8.
    expect(times.get(3)).toBe(7)
    expect(times.get(4)).toBeCloseTo(12.8, 10)

    // Ninguna Estación de la Etapa k aparece antes de (k-1)*STAGE_INTERVAL.
    const stageFloor = (2 - 1) * STAGE_INTERVAL // 7
    expect(times.get(3)!).toBeGreaterThanOrEqual(stageFloor)
    expect(times.get(4)!).toBeGreaterThanOrEqual(stageFloor)

    // Justo después de la primera (g=3), solo esa está revelada (además de Etapa 1).
    const afterFirst = revealedStationIds(times, 7)
    expect(afterFirst.has(3)).toBe(true)
    expect(afterFirst.has(4)).toBe(false)

    // En t = 12.8 ambas están reveladas.
    const afterSecond = revealedStationIds(times, 12.8)
    expect(afterSecond.has(3)).toBe(true)
    expect(afterSecond.has(4)).toBe(true)
  })

  it('el conjunto revelado es monótono no decreciente en el tiempo', () => {
    const times = buildRevealTimes(testMap())
    let prevSize = -1
    for (let t = 0; t <= 3 * STAGE_INTERVAL; t += 0.5) {
      const size = revealedStationIds(times, t).size
      expect(size).toBeGreaterThanOrEqual(prevSize)
      prevSize = size
    }
    // Al final, las 5 Estaciones están reveladas.
    expect(revealedStationIds(times, 3 * STAGE_INTERVAL).size).toBe(5)
  })
})
