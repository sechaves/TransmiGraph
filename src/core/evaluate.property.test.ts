// core/evaluate.property.test.ts — Pruebas de propiedad de `evaluate.ts` con
// fast-check (Task 6.3).
//
// Valida con fast-check (>= 100 casos por propiedad) dos invariantes de la
// Evaluación enunciados en design.md:
//
//   - Property 5:  Conexión por etapas  (Req 11.1)
//   - Property 15: P vacío               (Req 10.9, 10.13)
//
// El generador `arbitraryValidMap` (src/core/testing/arbitraries.ts) produce
// MapData que SIEMPRE pasan `loadMap`; aquí los convertimos a GameMap con
// `loadMap`, generamos Pasajeros con `buildSchedule` + `generatePassengers` y
// evaluamos con `evaluate`.
//
// Cada prueba usa numRuns = 150 (>= 100) y un timeout explícito de 30 s: bajo
// la ejecución paralela del suite completo, 150 casos x todas las Etapas (cada
// una con su Dijkstra sobre G[V_k]) pueden superar el límite por defecto de
// 5 s de Vitest.
//
// _Requirements: 10.9, 10.13, 11.1_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { evaluate } from './evaluate';
import type { Line } from './expanded';
import { loadMap, type GameMap } from './map';
import { buildSchedule, generatePassengers } from './passengers';
import { arbitraryValidMap } from './testing/arbitraries';

// Convierte un MapData válido en GameMap. El generador garantiza `ok: true`,
// pero si por algún motivo fallara, lanzamos para no enmascarar el problema.
function toGameMap(data: Parameters<typeof loadMap>[0]): GameMap {
  const result = loadMap(data);
  if (!result.ok) {
    throw new Error(`arbitraryValidMap produjo un mapa inválido: ${result.error.code}`);
  }
  return result.map;
}

// Semillas enteras de 32 bits sin signo (el dominio de `mulberry32`).
const arbSeed = fc.integer({ min: 0, max: 0xffffffff });

// Mapas con varias Etapas para ejercitar horizontes intermedios y el final.
const arbMap = arbitraryValidMap({ minStations: 3, maxStations: 14, minStages: 2, maxStages: 5 });

// --- Property 5: Conexión por etapas (Req 11.1) -----------------------------
//
// Para todo mapa que supera `loadMap`, toda Etapa k (1..m) y todo Pasajero
// p=(s,θ) generado con evalStage k, la distancia d*_k(s,θ) en G[V_k] es FINITA.
//
// Elección de verificación: d*_k solo depende del MAPA (G[V_k]), no de las
// Líneas del jugador. Por eso pasamos `lines = []`: eso vuelve sH = ∞ (ningún
// camino en H), lo cual NO nos importa aquí; solo inspeccionamos `sStar` y los
// `optimalPaths[i].dist`, que son exactamente los d*_k. Verificar la parte de
// d*_k por este camino es la forma más directa y limpia de probar Property 5.
describe('Property 5: Conexión por etapas (Req 11.1)', () => {
  it('cada d*_k de un Pasajero válido es finito; sStar es finito (>= 100 casos)', () => {
    fc.assert(
      fc.property(arbSeed, arbMap, (seed, data) => {
        const map = toGameMap(data);
        const lines: Line[] = []; // d*_k no depende de las Líneas.

        for (let k = 1; k <= map.stageCount; k++) {
          const schedule = buildSchedule(map, k);
          const P = generatePassengers(seed, map, schedule);
          const result = evaluate(P, map, k, lines);

          // S* = Σ d*_k debe ser finito (ningún sumando ∞).
          expect(Number.isFinite(result.sStar)).toBe(true);

          // Hay un Camino_Óptimo por Pasajero y cada d*_k es finito (>= 1).
          expect(result.optimalPaths.length).toBe(P.length);
          for (const op of result.optimalPaths) {
            expect(Number.isFinite(op.dist)).toBe(true);
            expect(op.dist).toBeGreaterThanOrEqual(1);
            // Un d*_k finito debe venir con un camino reconstruido no vacío.
            expect(op.path.length).toBeGreaterThan(0);
          }
        }
      }),
      { numRuns: 150 },
    );
  }, 30000);
});

// --- Property 15: P vacío (Req 10.9, 10.13) ---------------------------------
//
// (⇐) Para todo mapa, toda Etapa k y CUALQUIER conjunto de Líneas,
//     evaluate([], map, k, lines) devuelve sStar=0, sH=0, r=1, stars=3.
// (⇒) Refuerzo del "si y solo si": para P NO vacío generado, sStar > 0, porque
//     cada Pasajero aporta d*_k >= 1 (θ ≠ τ(s) y Pesos >= 1).
describe('Property 15: P vacío (Req 10.9, 10.13)', () => {
  it('P = ∅ => sStar=0, sH=0, r=1, 3★ para cualquier conjunto de Líneas (>= 100 casos)', () => {
    fc.assert(
      fc.property(arbSeed, arbMap, (seed, data) => {
        const map = toGameMap(data);

        // Una Línea no vacía construida con las 3 Estaciones de la Etapa 1
        // (siempre existen y están conectadas en triángulo por el generador),
        // para comprobar que P vacío da el mismo resultado con y sin Líneas.
        const v1 = map.visibleAt(1).map((s) => s.id);
        const someLines: Line[] = [
          { id: 0, color: '#000000', stations: [...v1], closed: false },
        ];

        for (let k = 1; k <= map.stageCount; k++) {
          for (const lines of [[] as Line[], someLines]) {
            const result = evaluate([], map, k, lines);
            expect(result.sStar).toBe(0);
            expect(result.sH).toBe(0);
            expect(result.r).toBe(1);
            expect(result.stars).toBe(3);
            expect(result.optimalPaths.length).toBe(0);
          }
        }

        // El `seed` no se usa en la rama P vacío; se incluye en la firma solo
        // para compartir el mismo par (seed, map) con el refuerzo de abajo.
        void seed;
      }),
      { numRuns: 150 },
    );
  }, 30000);

  it('P ≠ ∅ => sStar > 0 (cada Pasajero aporta d*_k >= 1) (>= 100 casos)', () => {
    fc.assert(
      fc.property(arbSeed, arbMap, (seed, data) => {
        const map = toGameMap(data);
        const lines: Line[] = []; // sStar no depende de las Líneas.

        let sawNonEmpty = false;
        for (let k = 1; k <= map.stageCount; k++) {
          const schedule = buildSchedule(map, k);
          const P = generatePassengers(seed, map, schedule);
          if (P.length === 0) continue; // el sentido (⇒) solo aplica a P ≠ ∅
          sawNonEmpty = true;
          const result = evaluate(P, map, k, lines);
          // Cada d*_k >= 1 => S* >= |P| > 0.
          expect(result.sStar).toBeGreaterThanOrEqual(P.length);
          expect(result.sStar).toBeGreaterThan(0);
        }
        // No exigimos que SIEMPRE haya un P no vacío (la propiedad es
        // condicional), pero devolvemos algo verdadero para fast-check.
        return sawNonEmpty || true;
      }),
      { numRuns: 150 },
    );
  }, 30000);
});
