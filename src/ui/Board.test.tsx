// ui/Board.test.tsx — Prueba RTL del Board sobre el Mapa_Prueba (Task 7.3, Req 12.6).
//
// Para cada Etapa k del Mapa_Prueba, el Board debe renderizar EXACTAMENTE las
// Estaciones de V_k = map.visibleAt(k) (los ids con stage <= k): ni de más ni
// de menos. Se compara el conjunto de `data-station-id` del DOM con el conjunto
// esperado, verificando tamaño e igualdad de conjuntos. Además se comprueba que
// no se dibuja ninguna Estación con stage > k y que las Avenidas dibujadas
// tienen ambos extremos en V_k.
//
// RTL limpia el DOM entre tests automáticamente (globals + jsdom en vite.config
// y el setup de jest-dom); aun así usamos el `cleanup` explícito de RTL tras
// cada render dentro del bucle de etapas para aislar cada iteración.

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import testMap from '../data/test-map.json'
import { Board } from './Board'

afterEach(cleanup)

// Carga única del Mapa_Prueba; si falla la validación, abortamos con un mensaje
// claro (no debería ocurrir: test-map.json es un mapa válido).
function loadTestMap(): GameMap {
  const result = loadMap(testMap)
  if (!result.ok) {
    throw new Error(
      `El Mapa_Prueba no cargó (code=${result.error.code}): ${result.error.message}`,
    )
  }
  return result.map
}

// Conjunto de ids renderizados a partir de los nodos con data-station-id.
function renderedStationIds(container: HTMLElement): Set<number> {
  const nodes = container.querySelectorAll('[data-station-id]')
  const ids = new Set<number>()
  for (const node of Array.from(nodes)) {
    const raw = node.getAttribute('data-station-id')
    expect(raw).not.toBeNull()
    ids.add(Number(raw))
  }
  return ids
}

describe('Board (Req 12.6): por cada Etapa renderiza exactamente V_k', () => {
  const map = loadTestMap()

  it('el Mapa_Prueba tiene varias Etapas para cubrir', () => {
    // El Mapa_Prueba define 4 Etapas; esto asegura que el bucle cubre > 1.
    expect(map.stageCount).toBeGreaterThanOrEqual(2)
  })

  // Una comprobación por cada Etapa k = 1..stageCount.
  for (let k = 1; k <= map.stageCount; k++) {
    it(`Etapa ${k}: renderiza exactamente las Estaciones de V_${k}`, () => {
      const { container } = render(<Board map={map} stage={k} />)

      const expectedVisible = map.visibleAt(k)
      const expectedIds = new Set(expectedVisible.map((s) => s.id))
      const actualIds = renderedStationIds(container)

      // Igualdad EXACTA de conjuntos: mismo tamaño y mismos elementos.
      expect(actualIds.size).toBe(expectedIds.size)
      expect([...actualIds].sort((a, b) => a - b)).toEqual(
        [...expectedIds].sort((a, b) => a - b),
      )
      for (const id of expectedIds) expect(actualIds.has(id)).toBe(true)
      for (const id of actualIds) expect(expectedIds.has(id)).toBe(true)

      // El SVG expone la Etapa dibujada.
      const svg = container.querySelector('svg')
      expect(svg?.getAttribute('data-stage')).toBe(String(k))

      // No se dibuja ninguna Estación con stage > k.
      const stationNodes = container.querySelectorAll(
        '[data-layer="stations"] [data-station-id]',
      )
      for (const node of Array.from(stationNodes)) {
        const stageValue = Number(node.getAttribute('data-stage-value'))
        expect(stageValue).toBeLessThanOrEqual(k)
      }

      // Las Avenidas dibujadas tienen ambos extremos en V_k.
      const avenueNodes = container.querySelectorAll('[data-avenue]')
      for (const node of Array.from(avenueNodes)) {
        const [u, v] = (node.getAttribute('data-avenue') ?? '')
          .split('-')
          .map(Number)
        expect(expectedIds.has(u)).toBe(true)
        expect(expectedIds.has(v)).toBe(true)
      }
    })
  }
})

describe('Board (robustez): props opcionales ausentes y última Etapa', () => {
  const map = loadTestMap()

  it('con stage = stageCount dibuja TODAS las Estaciones del mapa', () => {
    const { container } = render(<Board map={map} stage={map.stageCount} />)
    const actualIds = renderedStationIds(container)
    expect(actualIds.size).toBe(map.stations.size)
    for (const id of map.stations.keys()) {
      expect(actualIds.has(id)).toBe(true)
    }
  })

  it('no rompe sin props opcionales (sin lines ni buses)', () => {
    const { container } = render(<Board map={map} stage={1} />)
    // Las capas existen pero sin contenido de líneas ni buses.
    expect(container.querySelector('[data-layer="lines"]')).not.toBeNull()
    expect(container.querySelector('[data-layer="buses"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-line-id]').length).toBe(0)
    expect(container.querySelectorAll('[data-bus-id]').length).toBe(0)
    // V_1 = exactamente 3 Estaciones (Etapa 1 del Mapa_Prueba).
    expect(renderedStationIds(container).size).toBe(3)
  })
})
