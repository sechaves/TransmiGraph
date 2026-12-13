// core/evaluate.reference.sref.property.test.ts — Pruebas de propiedad del MODO
// REFERENCIA de `evaluate` (Tasks 2.3, 2.4, 2.5, 2.6, 2.7).
//
// Reúne cinco propiedades del diseño sobre la evaluación con Red_Referencia:
//
//   **Feature: optimo-referencia, Property 2: S_ref es la suma de playerDistToType sobre la referencia**
//   **Validates: Requirements 1.2, 1.3**
//
//   **Feature: optimo-referencia, Property 3: Red del jugador igual a la referencia da r = 1**
//   **Validates: Requirements 2.1, 2.4**
//
//   **Feature: optimo-referencia, Property 4: Monotonía del cociente respecto al costo del jugador**
//   **Validates: Requirements 2.1, 2.2, 2.3**
//
//   **Feature: optimo-referencia, Property 5: r ≤ 1 implica 3★**
//   **Validates: Requirements 2.4, 2.5**
//
//   **Feature: optimo-referencia, Property 8: Propagación de d_ref infinito**
//   **Validates: Requirements 4.3**
//
// GENERACIÓN
// ----------
// Mapas de `arbitraryValidMap` (grafo COMPLETO: todo par de Estaciones es una
// Avenida). Las Líneas de referencia y del jugador son caminos (`buildPath`)
// por ese grafo. Para la MONOTONÍA (Property 4) se construyen pares de redes
// comparables: una referencia con rodeo y un jugador DIRECTO (mejor), igual
// (r = 1) o con rodeo más largo (peor), sobre un único Pasajero, de modo que
// S_H y S_ref sean exactamente las longitudes de esos caminos.
//
// fast-check corre numRuns ≥ 100 en cada propiedad.

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  REFERENCE_THRESHOLDS,
  evaluate,
  type Thresholds,
} from './evaluate';
import type { Line } from './expanded';
import { playerDistToType } from './expanded';
import { loadMap, type GameMap, type MapData } from './map';
import { buildSchedule, generatePassengers, type Passenger } from './passengers';
import { arbitraryValidMap } from './testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

function loadOrThrow(data: MapData): GameMap {
  const loaded = loadMap(data);
  if (!loaded.ok) throw new Error(`mapa inválido inesperado: ${loaded.error.code}`);
  return loaded.map;
}

// Camino por el grafo COMPLETO sin revisitar Estaciones (todo par es Avenida).
function buildPath(
  map: GameMap,
  id: number,
  startSeed: number,
  stepSeeds: readonly number[],
): Line {
  const ids = [...map.stations.keys()];
  const start = ids[startSeed % ids.length];
  const stations: number[] = [start];
  let prev = -1;
  let current = start;

  for (const seed of stepSeeds) {
    const neighbors = map.adjacency.get(current) ?? [];
    const candidates = neighbors.map((e) => e.to).filter((to) => to !== prev);
    if (candidates.length === 0) break;
    const next = candidates[seed % candidates.length];
    if (stations.includes(next)) break;
    stations.push(next);
    prev = current;
    current = next;
  }

  return { id, color: COLORS[id % COLORS.length], stations, closed: false };
}

// S_ref de referencia calculado como ORÁCULO independiente (igual que lo hace
// el modo clásico con S_H): suma de playerDistToType sobre los Pasajeros.
function sumPlayerDist(
  lines: readonly Line[],
  map: GameMap,
  P: readonly Passenger[],
): number {
  let sum = 0;
  for (const p of P) sum += playerDistToType(lines, map, p.origin, p.type);
  return sum;
}

const arbSeed = fc.integer({ min: 0, max: 0xffffffff });
const arbMap = arbitraryValidMap({ minStations: 5, maxStations: 14, minStages: 1, maxStages: 4 });

// ---------------------------------------------------------------------------
// Property 2 — sStar == Σ playerDistToType(reference, …) y r == sH/sStar.
// ---------------------------------------------------------------------------
const refScenarioArb = arbMap.chain((data) =>
  fc.record({
    data: fc.constant(data),
    seed: arbSeed,
    refSpecs: fc.array(
      fc.record({
        startSeed: fc.nat({ max: 100_000 }),
        stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 1, maxLength: 8 }),
      }),
      { minLength: 1, maxLength: 3 },
    ),
    playerSpecs: fc.array(
      fc.record({
        startSeed: fc.nat({ max: 100_000 }),
        stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 0, maxLength: 8 }),
      }),
      { minLength: 0, maxLength: 3 },
    ),
  }),
);

describe('Feature: optimo-referencia, Property 2: S_ref es la suma de playerDistToType sobre la referencia — Validates: Requirements 1.2, 1.3', () => {
  it('sStar == Σ playerDistToType(reference,…) y r == sH/sStar (≥ 100 casos)', () => {
    fc.assert(
      fc.property(refScenarioArb, ({ data, seed, refSpecs, playerSpecs }) => {
        const map = loadOrThrow(data);
        const reference: Line[] = refSpecs.map((s, i) =>
          buildPath(map, i, s.startSeed, s.stepSeeds),
        );
        const playerLines: Line[] = playerSpecs.map((s, i) =>
          buildPath(map, i, s.startSeed, s.stepSeeds),
        );

        for (let k = 1; k <= map.stageCount; k++) {
          const P = generatePassengers(seed, map, buildSchedule(map, k));
          if (P.length === 0) continue;

          const res = evaluate(P, map, k, playerLines, undefined, 0, { reference });

          // sStar = S_ref = Σ playerDistToType(reference, …) (oráculo externo).
          const expectedSRef = sumPlayerDist(reference, map, P);
          expect(res.sStar).toBe(expectedSRef);

          // sH = Σ playerDistToType(playerLines, …) — misma métrica.
          const expectedSH = sumPlayerDist(playerLines, map, P);
          expect(res.sH).toBe(expectedSH);

          // r = sH / sStar (con la convención documentada para ∞).
          expect(res.r).toBe(expectedSH / expectedSRef);

          // Modo referencia: usedReference true y optimalPaths vacío.
          expect(res.usedReference).toBe(true);
          expect(res.optimalPaths).toEqual([]);
        }
      }),
      { numRuns: 150 },
    );
  }, 30_000);
});

// ---------------------------------------------------------------------------
// Property 3 — jugador IGUAL a la referencia ⇒ r = 1 (cuando no hay d_ref ∞).
// ---------------------------------------------------------------------------
describe('Feature: optimo-referencia, Property 3: Red del jugador igual a la referencia da r = 1 — Validates: Requirements 2.1, 2.4', () => {
  it('lines === reference y referencia completa ⇒ r = 1 y 3★ (≥ 100 casos)', () => {
    fc.assert(
      fc.property(refScenarioArb, ({ data, seed, refSpecs }) => {
        const map = loadOrThrow(data);
        const reference: Line[] = refSpecs.map((s, i) =>
          buildPath(map, i, s.startSeed, s.stepSeeds),
        );

        for (let k = 1; k <= map.stageCount; k++) {
          const P = generatePassengers(seed, map, buildSchedule(map, k));
          if (P.length === 0) continue;

          // Solo ejercitamos la propiedad cuando la referencia conecta a TODOS
          // los Pasajeros (sin d_ref = ∞); si no, r = 0 por la regla del borde.
          const sRef = sumPlayerDist(reference, map, P);
          fc.pre(Number.isFinite(sRef));

          // Jugador IGUAL a la referencia.
          const res = evaluate(P, map, k, reference, undefined, 0, { reference });
          expect(res.r).toBe(1);
          expect(res.stars).toBe(3);
        }
      }),
      { numRuns: 150 },
    );
  }, 30_000);
});

// ---------------------------------------------------------------------------
// Property 4 — Monotonía: con la MISMA referencia (completa, S_ref finito y
// > 0), el cociente r = S_H / S_ref es MONÓTONO en el costo del jugador S_H:
//   - S_H < S_ref  ⇒ r < 1
//   - S_H = S_ref  ⇒ r = 1
//   - S_H > S_ref finito ⇒ r > 1
// En el grafo COMPLETO `playerDistToType` puede enrutar a CUALQUIER Estación del
// Tipo buscado, así que no se asume qué camino concreto es menor: se MIDE el
// costo real de cada red del jugador con `playerDistToType` y se comprueba que
// el signo de (r − 1) coincide con el signo de (S_H − S_ref). Para poblar los
// tres casos se generan varias redes del jugador distintas (incluida la IGUAL a
// la referencia, que fuerza S_H = S_ref) y se verifica la monotonía en cada una.
// ---------------------------------------------------------------------------
const monotonArb = arbitraryValidMap({ minStations: 5, maxStations: 12, minStages: 1, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      refSpec: fc.record({
        startSeed: fc.nat({ max: 100_000 }),
        stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 1, maxLength: 6 }),
      }),
      // Varias redes del jugador candidatas, para poblar r<1, r=1 y r>1.
      playerSpecs: fc.array(
        fc.record({
          startSeed: fc.nat({ max: 100_000 }),
          stepSeeds: fc.array(fc.nat({ max: 100_000 }), { minLength: 0, maxLength: 6 }),
        }),
        { minLength: 1, maxLength: 4 },
      ),
      seed: arbSeed,
    }),
);

describe('Feature: optimo-referencia, Property 4: Monotonía del cociente respecto al costo del jugador — Validates: Requirements 2.1, 2.2, 2.3', () => {
  it('signo de (r − 1) == signo de (S_H − S_ref) para toda red del jugador (≥ 100 casos)', () => {
    fc.assert(
      fc.property(monotonArb, ({ data, refSpec, playerSpecs, seed }) => {
        const map = loadOrThrow(data);
        const reference: Line[] = [buildPath(map, 0, refSpec.startSeed, refSpec.stepSeeds)];

        // Se ejercita sobre Pasajeros reales (no vacío) con una referencia
        // COMPLETA sobre ellos (S_ref finito y > 0).
        const P = generatePassengers(seed, map, buildSchedule(map, map.stageCount));
        fc.pre(P.length >= 1);
        const sRef = sumPlayerDist(reference, map, P);
        fc.pre(Number.isFinite(sRef) && sRef > 0);

        // Redes candidatas del jugador + la IGUAL a la referencia (S_H = S_ref).
        const players: Line[][] = playerSpecs.map((s, i) => [
          buildPath(map, i, s.startSeed, s.stepSeeds),
        ]);
        players.push(reference); // jugador == referencia ⇒ r = 1 garantizado.

        for (const playerLines of players) {
          const sH = sumPlayerDist(playerLines, map, P);
          const res = evaluate(P, map, map.stageCount, playerLines, undefined, 0, { reference });

          // Invariante exacto: r = S_H / S_ref (con S_ref finito y > 0).
          expect(res.r).toBe(sH / sRef);

          // Monotonía: el orden entre r y 1 refleja el orden entre S_H y S_ref.
          if (!Number.isFinite(sH)) {
            // S_H = ∞ ⇒ r = ∞ (no finito), el "peor" extremo.
            expect(Number.isFinite(res.r)).toBe(false);
          } else if (sH < sRef) {
            expect(res.r).toBeLessThan(1);
          } else if (sH === sRef) {
            expect(res.r).toBe(1);
          } else {
            expect(res.r).toBeGreaterThan(1);
          }
        }
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});

// ---------------------------------------------------------------------------
// Property 5 — r ≤ three ⇒ 3★, con los Umbrales del modo referencia. En
// particular todo r ≤ 1 obtiene 3★. Se verifica contra REFERENCE_THRESHOLDS.
// ---------------------------------------------------------------------------
describe('Feature: optimo-referencia, Property 5: r ≤ 1 implica 3★ — Validates: Requirements 2.4, 2.5', () => {
  it('con Umbrales de referencia, r finito ≤ three ⇒ 3★ (≥ 100 casos)', () => {
    fc.assert(
      fc.property(refScenarioArb, ({ data, seed, refSpecs, playerSpecs }) => {
        const map = loadOrThrow(data);
        const reference: Line[] = refSpecs.map((s, i) =>
          buildPath(map, i, s.startSeed, s.stepSeeds),
        );
        const playerLines: Line[] = playerSpecs.map((s, i) =>
          buildPath(map, i, s.startSeed, s.stepSeeds),
        );
        const thr: Thresholds = REFERENCE_THRESHOLDS;

        for (let k = 1; k <= map.stageCount; k++) {
          const P = generatePassengers(seed, map, buildSchedule(map, k));
          if (P.length === 0) continue;

          const res = evaluate(P, map, k, playerLines, undefined, 0, { reference });

          // La propiedad: si r es finito y r ≤ three ⇒ 3★.
          if (Number.isFinite(res.r) && res.r <= thr.three) {
            expect(res.stars).toBe(3);
          }
          // Y el refuerzo del enunciado: todo r ≤ 1 (≤ three = 1.5) da 3★.
          if (Number.isFinite(res.r) && res.r <= 1) {
            expect(res.stars).toBe(3);
          }
        }
      }),
      { numRuns: 150 },
    );
  }, 30_000);
});

// ---------------------------------------------------------------------------
// Property 8 — d_ref = ∞ ⇒ sStar = ∞ y r = 0 ⇒ 3★ (jugador mejor que una
// referencia imposible). Se fuerza una referencia INCOMPLETA: el Pasajero tiene
// origen en una Estación que NO está en ninguna línea de referencia, de modo
// que d_ref = ∞. El jugador SÍ conecta al Pasajero (S_H finito) para que
// r = sH / ∞ = 0.
// ---------------------------------------------------------------------------
const infArb = arbitraryValidMap({ minStations: 5, maxStations: 12, minStages: 1, maxStages: 3 }).chain(
  (data) =>
    fc.record({
      data: fc.constant(data),
      pick: fc.array(fc.nat({ max: 100_000 }), { minLength: 3, maxLength: 3 }),
    }),
);

describe('Feature: optimo-referencia, Property 8: Propagación de d_ref infinito — Validates: Requirements 4.3', () => {
  it('algún d_ref = ∞ ⇒ sStar = ∞, r = 0 y 3★ (≥ 100 casos)', () => {
    fc.assert(
      fc.property(infArb, ({ data, pick }) => {
        const map = loadOrThrow(data);
        const ids = [...map.stations.keys()];
        fc.pre(ids.length >= 3);

        // Tres Estaciones distintas: o (origen del Pasajero), tg (destino) y
        // refStart (la referencia NO toca a o).
        const pool = [...ids];
        const chosen: number[] = [];
        for (let i = 0; i < 3; i++) {
          const idx = pick[i] % pool.length;
          chosen.push(pool[idx]);
          pool.splice(idx, 1);
        }
        const [o, tg, refStart] = chosen;

        const type = map.stations.get(tg)!.type;
        fc.pre(map.stations.get(o)!.type !== type);

        const P: Passenger[] = [{ id: 1, origin: o, type, appearsAt: 0 }];

        // Referencia que NO contiene a `o`: d_ref(o, type) = ∞.
        const reference: Line[] = [
          { id: 0, color: '#aaa', stations: [refStart, tg], closed: false },
        ];
        fc.pre(playerDistToType(reference, map, o, type) === Infinity);

        // Jugador que SÍ conecta a o con un destino del Tipo (directo o → tg).
        const playerLines: Line[] = [
          { id: 0, color: '#bbb', stations: [o, tg], closed: false },
        ];
        fc.pre(Number.isFinite(playerDistToType(playerLines, map, o, type)));

        const res = evaluate(P, map, 1, playerLines, undefined, 0, { reference });

        expect(res.sStar).toBe(Infinity);
        expect(res.r).toBe(0); // sH finito / ∞ = 0
        expect(res.stars).toBe(3); // r = 0 ≤ three
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});
