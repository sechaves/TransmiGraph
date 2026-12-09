// core/sim/step.livebuses.property.test.ts — Prueba de EXPLORACIÓN de la bug
// condition del bugfix `partida-buses-en-vivo` (Task 1, property-based).
//
// Property 1 (Bug Condition): toda Línea viva (no en retirada) de n Estaciones,
// tras aplicar una edición en vivo (`create`/`extend`) y avanzar `step`, debe
// terminar con EXACTAMENTE `busesFor(n) = 1 + ⌊n/5⌋` Buses.
//
//   **Validates: Requirements 1.1, 1.2, 2.1, 2.2**
//
// IMPORTANTE (flujo bugfix): esta prueba DEBE FALLAR sobre el código ACTUAL (sin
// arreglar). La falla CONFIRMA el bug: las Líneas dibujadas en vivo quedan sin
// Buses porque los Buses solo nacen en `createGame`, y `editLines` nunca crea
// Buses para las Líneas nuevas o extendidas. Cuando el arreglo (reconciliación
// de Buses en `subStep`) esté implementado, esta MISMA prueba pasará (Task 3.2).
//
// Enfoque: se generan mapas válidos con `arbitraryValidMap` (grafo COMPLETO, así
// que cualquier par de Estaciones distintas es una Avenida válida). Las
// Estaciones 0, 1, 2 pertenecen SIEMPRE a la Etapa 1 (V₁), que es la Etapa
// vigente al arrancar la partida, de modo que son elecciones seguras para las
// ediciones en vivo. No se duplican generadores: se reutiliza el arbitrary del
// módulo de testing.

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { loadMap, type GameMap } from '../map';
import { arbitraryValidMap } from '../testing/arbitraries';
import {
  createGame,
  queueEdit,
  step,
  busesFor,
  type GameState,
} from './step';

const SEED = 12345; // Semilla fija de `createGame` (determinismo del Core).

// Carga un `GameMap` a partir del `MapData` generado. El generador produce, por
// construcción, mapas que SIEMPRE pasan `loadMap`.
function toGameMap(data: Parameters<typeof loadMap>[0]): GameMap {
  const result = loadMap(data);
  if (!result.ok) throw new Error('mapa inválido: ' + result.error.message);
  return result.map;
}

// Avanza `seconds` s en subpasos de `dt` (determinista) para consumir ediciones
// encoladas y estabilizar el conteo de Buses. `applyPendingEdits` corre en el
// PRIMER subpaso, de modo que un único `step` ya aplicaría la edición; se avanza
// un poco más para dar holgura (el conteo de Buses no cambia por el movimiento).
function run(state: GameState, seconds: number, dt = 0.1): GameState {
  let s = state;
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < steps; i++) s = step(s, dt);
  return s;
}

// Cuenta los Buses VIVOS (no en retirada) asociados a una Línea.
function countBuses(state: GameState, lineId: number): number {
  return state.buses.filter((b) => b.line === lineId && b.status === 'active').length;
}

// =============================================================================
// Caso A — `create` en una partida arrancada SIN Líneas (Req 1.1, 2.1).
// =============================================================================
//
// Sobre `createGame(SEED, map, [])` se encola `create [0, 1]` (par distinto en
// V₁, Avenida válida del grafo completo) y se avanza. La Línea recién creada
// tiene n = 2 Estaciones, luego debe tener `busesFor(2) = 1` Bus. En el código
// SIN arreglar queda con 0 → la aserción FALLA (contraejemplo que prueba el bug).
describe('Property 1 (Bug Condition) — Caso A: create en vivo sin Líneas', () => {
  it('una Línea creada en vivo tiene busesFor(2) = 1 Bus', () => {
    fc.assert(
      fc.property(arbitraryValidMap(), (mapData) => {
        const map = toGameMap(mapData);
        const a = 0;
        const b = 1; // 0 y 1 están SIEMPRE en V₁ (Etapa 1) y son distintas.
        // Confirmación de que ambas Estaciones existen en el mapa.
        expect(map.stations.has(a)).toBe(true);
        expect(map.stations.has(b)).toBe(true);

        const state0 = createGame(SEED, map, []);
        const s1 = queueEdit(state0, { type: 'create', stations: [a, b] });
        const after = run(s1, 0.3);

        // Tras aplicar la edición hay exactamente UNA Línea viva: tomamos su id.
        expect(after.lines).toHaveLength(1);
        const line = after.lines[0];
        expect(after.retiring).not.toContain(line.id);

        // Property 1: la Línea viva de n = 2 Estaciones debe tener busesFor(2) = 1.
        expect(countBuses(after, line.id)).toBe(busesFor(line.stations.length));
      }),
      { numRuns: 100 },
    );
  });
});

// =============================================================================
// Caso B — `extend` que cruza un múltiplo de 5 (Req 1.2, 2.2).
// =============================================================================
//
// Se construye una Línea viva de 4 Estaciones [0, 1, 2, 3] (busesFor(4) = 1) con
// un `create [0, 1]` y dos `extend` sucesivos, y luego un `extend` más hasta
// n = 5 Estaciones, que cruza el múltiplo de 5. El número de Buses de esa Línea
// debe converger a `busesFor(5) = 2`. En el código SIN arreglar queda con el
// Bus original (o 0, si el create en vivo tampoco creó Buses) → la aserción
// FALLA (contraejemplo que prueba el bug del cupo de Buses tras extender).
//
// El mapa se genera con >= 5 Estaciones para garantizar que existen las ids
// 0..4 (0,1,2 en V₁; 3,4 en Etapas posteriores, ya reveladas al avanzar `step`
// lo suficiente: la Etapa 2 se revela a los 7 s).
describe('Property 1 (Bug Condition) — Caso B: extend cruzando múltiplo de 5', () => {
  it('una Línea viva extendida a 5 Estaciones converge a busesFor(5) = 2 Buses', () => {
    fc.assert(
      fc.property(arbitraryValidMap({ minStations: 5 }), (mapData) => {
        const map = toGameMap(mapData);
        // Estaciones 0..4 existen (minStations = 5). 0,1,2 en V₁; 3,4 posteriores.
        for (const s of [0, 1, 2, 3, 4]) expect(map.stations.has(s)).toBe(true);

        // Partida sin Líneas: create [0,1] y dos extends hasta n = 4.
        let s = createGame(SEED, map, []);
        s = queueEdit(s, { type: 'create', stations: [0, 1] });
        s = run(s, 0.3);
        const lineId = s.lines[0].id;

        s = queueEdit(s, { type: 'extend', line: lineId, station: 2 });
        s = run(s, 0.3);
        s = queueEdit(s, { type: 'extend', line: lineId, station: 3 });
        s = run(s, 0.3);
        expect(s.lines[0].stations).toHaveLength(4);

        // Extiende a n = 5 (cruza el múltiplo de 5) y avanza para estabilizar.
        s = queueEdit(s, { type: 'extend', line: lineId, station: 4 });
        const after = run(s, 0.5);

        const line = after.lines.find((l) => l.id === lineId);
        expect(line).toBeDefined();
        expect(line!.stations).toHaveLength(5);
        expect(after.retiring).not.toContain(lineId);

        // Property 1: n = 5 Estaciones ⇒ busesFor(5) = 2 Buses.
        expect(countBuses(after, lineId)).toBe(busesFor(line!.stations.length));
      }),
      { numRuns: 100 },
    );
  });
});

// =============================================================================
// CONTRAEJEMPLO (se completa tras ejecutar la prueba sobre el código sin arreglar)
// =============================================================================
//
// Resultado CONFIRMADO: AMBOS casos FALLAN sobre el código sin arreglar, lo que
// prueba el bug (las Líneas dibujadas en vivo quedan con 0 Buses).
//
// Ejecución: `npx vitest --run src/core/sim/step.livebuses.property.test.ts`
//   → Test Files 1 failed (1) · Tests 2 failed (2)
//
// Contraejemplo Caso A (create en vivo sin Líneas):
//   fast-check seed: -730257690  (shrunk 52 veces)
//   mapa mínimo:
//     stations: [
//       { id: 0, x: 0, y: 0, type: 'circle',  stage: 1 },
//       { id: 1, x: 3, y: 0, type: 'square',  stage: 1 },
//       { id: 2, x: 0, y: 3, type: 'circle',  stage: 1 },
//     ]
//   edición: create [0, 1]  → Línea viva de n = 2 Estaciones
//   esperado: busesFor(2) = 1 ; obtenido: 0   (AssertionError: expected +0 to be 1)
//
// Contraejemplo Caso B (extend cruzando múltiplo de 5):
//   fast-check seed: -1014324517  (shrunk 52 veces)
//   mapa mínimo:
//     stations: [
//       { id: 0, x: 0, y: 0, type: 'circle',  stage: 1 },
//       { id: 1, x: 3, y: 0, type: 'square',  stage: 1 },
//       { id: 2, x: 6, y: 0, type: 'circle',  stage: 1 },
//       { id: 3, x: 0, y: 3, type: 'circle',  stage: 2 },
//       { id: 4, x: 3, y: 3, type: 'circle',  stage: 2 },
//     ]
//   edición: create [0,1] + extend 2 + extend 3 + extend 4 → Línea viva de n = 5
//   esperado: busesFor(5) = 2 ; obtenido: 0   (AssertionError: expected +0 to be 2)
//
// Causa raíz (confirmada por el bug): los Buses solo se crean en `createGame`;
// `editLines` reescribe `state.lines` pero nunca toca `state.buses`, y falta un
// paso de reconciliación en `subStep` tras `applyPendingEdits`. En Caso A el
// obtenido es 0 (la partida arrancó sin Buses). En Caso B también es 0 (el
// `create` en vivo tampoco creó el Bus inicial), menor aún que el `busesFor(5)=2`
// exigido, de modo que la aserción falla.
