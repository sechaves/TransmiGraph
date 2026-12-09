// ui/matchFormat.busScreenPosition.property.test.ts — Task 2.3 (Property 2).
//
// Feature: transmigraph-partida, Property 2: La posición de pantalla de un Bus
//   cae en su Avenida a la fracción recorrida.
// **Validates: Requirements 5.3**
//
// Para un Bus con Estaciones `from` ≠ `to` presentes en el mapa y `progress` en
// `[0, peso]`, `busScreenPosition` devuelve el punto de la recta
// `centro(from) → centro(to)` a la fracción `clamp(progress / peso, 0, 1)`:
//   - en progress = 0 coincide con centro(from) y en progress = peso con centro(to);
//   - el punto es colineal con from/to y cae en el segmento (fracción en [0,1]);
//   - un progress fuera de [0, peso] se SATURA (clamp) al extremo;
//   - si `from` o `to` no están en el mapa, devuelve `null`.
//
// Se reutiliza `arbitraryValidMap` (con `realCoords` para que las coordenadas no
// sean siempre enteras) y `loadMap` del Core, de forma aditiva.
//
// fast-check corre numRuns = 200 (≥ 100).
//
// _Requirements: 5.3_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadMap, type GameMap } from '../core/map';
import { arbitraryValidMap } from '../core/testing/arbitraries';
import { busScreenPosition, type Point } from './matchFormat';

function centerOf(map: GameMap, id: number): Point {
  const s = map.stations.get(id);
  if (s === undefined) throw new Error(`estación ${id} ausente`);
  return { x: s.x, y: s.y };
}

// Área del triángulo (from, to, p) ·2: 0 ⇔ colineales.
function doubleArea(a: Point, b: Point, p: Point): number {
  return Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
}

describe('busScreenPosition (Property 2)', () => {
  it('cae en la Avenida centro(from)→centro(to) a la fracción recorrida', () => {
    fc.assert(
      fc.property(
        arbitraryValidMap({ minStations: 4, maxStations: 10, realCoords: true }),
        fc.nat(),
        fc.nat(),
        // Fracción deseada del recorrido dentro de [0, 1].
        fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
        (mapData, iSeed, jSeed, fraction) => {
          const res = loadMap(mapData);
          expect(res.ok).toBe(true);
          if (!res.ok) return;
          const map = res.map;

          const ids = [...map.stations.keys()];
          const from = ids[iSeed % ids.length];
          // `to` distinto de `from`.
          const to = ids[(iSeed + 1 + (jSeed % (ids.length - 1))) % ids.length];
          expect(from).not.toBe(to);

          const weight = map.weight(from, to);
          expect(Number.isFinite(weight)).toBe(true);
          expect(weight).toBeGreaterThanOrEqual(1);

          const progress = fraction * weight;
          const point = busScreenPosition({ from, to, progress }, map);
          expect(point).not.toBeNull();
          if (point === null) return;

          const a = centerOf(map, from);
          const b = centerOf(map, to);

          // Colinealidad: el punto está sobre la recta from→to.
          expect(doubleArea(a, b, point)).toBeLessThanOrEqual(1e-6 * (1 + weight));

          // Punto esperado por combinación convexa a la fracción clamp.
          const k = Math.min(1, Math.max(0, progress / weight));
          expect(point.x).toBeCloseTo(a.x + (b.x - a.x) * k, 9);
          expect(point.y).toBeCloseTo(a.y + (b.y - a.y) * k, 9);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('coincide con los extremos en progress = 0 y progress = peso', () => {
    fc.assert(
      fc.property(
        arbitraryValidMap({ minStations: 4, maxStations: 10, realCoords: true }),
        fc.nat(),
        fc.nat(),
        (mapData, iSeed, jSeed) => {
          const res = loadMap(mapData);
          if (!res.ok) return;
          const map = res.map;
          const ids = [...map.stations.keys()];
          const from = ids[iSeed % ids.length];
          const to = ids[(iSeed + 1 + (jSeed % (ids.length - 1))) % ids.length];
          const weight = map.weight(from, to);
          const a = centerOf(map, from);
          const b = centerOf(map, to);

          const atStart = busScreenPosition({ from, to, progress: 0 }, map);
          const atEnd = busScreenPosition({ from, to, progress: weight }, map);
          expect(atStart).not.toBeNull();
          expect(atEnd).not.toBeNull();
          if (atStart === null || atEnd === null) return;

          expect(atStart.x).toBeCloseTo(a.x, 9);
          expect(atStart.y).toBeCloseTo(a.y, 9);
          expect(atEnd.x).toBeCloseTo(b.x, 9);
          expect(atEnd.y).toBeCloseTo(b.y, 9);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('satura progress fuera de [0, peso] al extremo correspondiente', () => {
    fc.assert(
      fc.property(
        arbitraryValidMap({ minStations: 4, maxStations: 10, realCoords: true }),
        fc.nat(),
        fc.nat(),
        // Sobre-recorrido positivo (progress > peso) y recorrido negativo.
        fc.double({ min: 0.0001, max: 1000, noNaN: true, noDefaultInfinity: true }),
        (mapData, iSeed, jSeed, extra) => {
          const res = loadMap(mapData);
          if (!res.ok) return;
          const map = res.map;
          const ids = [...map.stations.keys()];
          const from = ids[iSeed % ids.length];
          const to = ids[(iSeed + 1 + (jSeed % (ids.length - 1))) % ids.length];
          const weight = map.weight(from, to);
          const a = centerOf(map, from);
          const b = centerOf(map, to);

          const over = busScreenPosition({ from, to, progress: weight + extra }, map);
          const under = busScreenPosition({ from, to, progress: -extra }, map);
          expect(over).not.toBeNull();
          expect(under).not.toBeNull();
          if (over === null || under === null) return;

          // progress > peso ⇒ saturado en `to`; progress < 0 ⇒ saturado en `from`.
          expect(over.x).toBeCloseTo(b.x, 9);
          expect(over.y).toBeCloseTo(b.y, 9);
          expect(under.x).toBeCloseTo(a.x, 9);
          expect(under.y).toBeCloseTo(a.y, 9);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('devuelve null si from o to no están en el mapa', () => {
    fc.assert(
      fc.property(
        arbitraryValidMap({ minStations: 4, maxStations: 10 }),
        fc.nat(),
        (mapData, iSeed) => {
          const res = loadMap(mapData);
          if (!res.ok) return;
          const map = res.map;
          const ids = [...map.stations.keys()];
          const present = ids[iSeed % ids.length];
          const absent = Math.max(...ids) + 1 + (iSeed % 5); // id inexistente

          expect(busScreenPosition({ from: absent, to: present, progress: 0 }, map)).toBeNull();
          expect(busScreenPosition({ from: present, to: absent, progress: 0 }, map)).toBeNull();
        },
      ),
      { numRuns: 200 },
    );
  });
});
