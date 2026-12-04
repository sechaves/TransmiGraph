// core/map.property.test.ts — Pruebas de propiedad de `map.ts` con fast-check (Task 2.4).
//
// Valida con fast-check (>= 100 casos por propiedad) los invariantes de
// `loadMap`/`serializeMap` enunciados en design.md:
//
//   - Property 1: Peso euclídeo redondeado  (Req 5.2)
//   - Property 2: Coordenadas no enteras aceptadas  (Req 5.9)
//   - Property 3: Ida y vuelta de la serialización  (Req 6.3)
//
// El generador `arbitraryValidMap` (src/core/testing/arbitraries.ts) produce
// MapData que SIEMPRE pasan `loadMap`. Una prueba extra verifica el propio
// generador sobre >= 200 mapas para que no genere basura en silencio.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadMap, serializeMap } from './map';
import { arbitraryValidMap, normalizeMap } from './testing/arbitraries';

// --- Verificación del generador --------------------------------------------
// Si el generador produjera un mapa inválido, estas pruebas de propiedad
// fallarían por la razón equivocada; aquí comprobamos que NO lo hace.
describe('generador arbitraryValidMap', () => {
  it('produce siempre mapas que loadMap acepta (>= 200 casos)', () => {
    fc.assert(
      fc.property(arbitraryValidMap({ minStations: 3, maxStations: 14, maxStages: 5 }), (data) => {
        const result = loadMap(data);
        expect(result.ok).toBe(true);
      }),
      { numRuns: 200 },
    );
  });

  it('con coordenadas reales también produce mapas válidos (>= 200 casos)', () => {
    fc.assert(
      fc.property(
        arbitraryValidMap({ minStations: 3, maxStations: 14, maxStages: 5, realCoords: true }),
        (data) => {
          const result = loadMap(data);
          expect(result.ok).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });
});

// --- Property 1: Peso euclídeo redondeado (Req 5.2) -------------------------
// Para todo MapData válido, cada Avenida de loadMap tiene
// w === round(hypot(dx, dy)) y w es entero >= 1.
describe('Property 1: Peso euclídeo redondeado (Req 5.2)', () => {
  it('todo par de estaciones tiene w = max(1, round(dist euclídea)) entero (>= 100 casos)', () => {
    fc.assert(
      fc.property(arbitraryValidMap({ minStations: 3, maxStations: 14, maxStages: 5 }), (data) => {
        const result = loadMap(data);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        const map = result.map;
        const byId = map.stations;
        // Grafo completo: la adyacencia de cada estación son todas las demás.
        for (const [id, neighbors] of map.adjacency) {
          const a = byId.get(id);
          expect(a).toBeDefined();
          if (!a) return;
          expect(neighbors.length).toBe(byId.size - 1);
          for (const { to, w } of neighbors) {
            const b = byId.get(to);
            expect(b).toBeDefined();
            if (!b) return;
            const expected = Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y)));
            expect(w).toBe(expected);
            expect(Number.isInteger(w)).toBe(true);
            expect(w).toBeGreaterThanOrEqual(1);
            expect(w).toBe(map.weight(id, to));
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});

// --- Property 2: Coordenadas no enteras aceptadas (Req 5.9) -----------------
// Para mapas con coordenadas reales (no enteras) y por lo demás válidos,
// loadMap NO falla por el valor de las coordenadas (ok: true), y al menos
// alguna coordenada es realmente no entera (para que la propiedad no sea
// trivial).
describe('Property 2: Coordenadas no enteras aceptadas (Req 5.9)', () => {
  it('loadMap acepta coordenadas reales no enteras (>= 100 casos)', () => {
    fc.assert(
      fc.property(
        arbitraryValidMap({ minStations: 3, maxStations: 14, maxStages: 5, realCoords: true }),
        (data) => {
          const hasNonInteger = data.stations.some(
            (s) => !Number.isInteger(s.x) || !Number.isInteger(s.y),
          );
          expect(hasNonInteger).toBe(true);
          const result = loadMap(data);
          expect(result.ok).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// --- Property 3: Ida y vuelta de la serialización (Req 6.3) -----------------
// Para todo MapData válido d, loadMap(JSON.parse(serializeMap(d))) tiene éxito
// y produce un mapa equivalente a loadMap(d): mismas Estaciones (id, x, y,
// type, stage) y mismas Avenidas con los mismos Pesos. Se compara de forma
// independiente del orden mediante normalizeMap.
describe('Property 3: Ida y vuelta de la serialización (Req 6.3)', () => {
  it('loadMap(parse(serialize(d))) equivale a loadMap(d) (>= 100 casos)', () => {
    fc.assert(
      fc.property(
        arbitraryValidMap({ minStations: 3, maxStations: 14, maxStages: 5, realCoords: true }),
        (data) => {
          const direct = loadMap(data);
          expect(direct.ok).toBe(true);

          const roundTripped = loadMap(JSON.parse(serializeMap(data)));
          expect(roundTripped.ok).toBe(true);

          if (!direct.ok || !roundTripped.ok) return;
          expect(normalizeMap(roundTripped.map)).toEqual(normalizeMap(direct.map));
        },
      ),
      { numRuns: 100 },
    );
  });
});
