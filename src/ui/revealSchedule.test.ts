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

  it('las Estaciones de la Etapa 2 aparecen de a una dentro de su ventana', () => {
    const times = buildRevealTimes(testMap())
    const windowStart = (2 - 1) * STAGE_INTERVAL // 7
    // 2 estaciones nuevas → fracciones 1/3 y 2/3 de la ventana.
    const t3 = times.get(3)!
    const t4 = times.get(4)!
    expect(t3).toBeGreaterThan(windowStart)
    expect(t4).toBeGreaterThan(t3) // aparecen en instantes distintos (de a una)
    expect(t4).toBeLessThan(windowStart + STAGE_INTERVAL) // ambas antes de la Etapa 3

    // Justo después de la primera, solo esa está revelada (además de la Etapa 1).
    const afterFirst = revealedStationIds(times, t3)
    expect(afterFirst.has(3)).toBe(true)
    expect(afterFirst.has(4)).toBe(false)

    // Al terminar la ventana de la Etapa 2, ambas están reveladas.
    const afterWindow = revealedStationIds(times, windowStart + STAGE_INTERVAL)
    expect(afterWindow.has(3)).toBe(true)
    expect(afterWindow.has(4)).toBe(true)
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
