// core/evaluate.theorem.property.test.ts — Pruebas de propiedad del TEOREMA (Task 6.4).
//
// **Property 13: Cota inferior y razón ≥ 1** — **Validates: Requirements 11.2**
// **Property 14: Monotonía de las Estrellas** — **Validates: Requirements 11.3**
//
// Este archivo verifica en código el teorema central del proyecto: el óptimo
// por etapas d*_k es una COTA INFERIOR de la distancia real del jugador d_H,
// de donde S* ≤ S_H y r = S_H/S* ≥ 1 (Property 13), y la razón r se traduce en
// Estrellas mediante una función NO CRECIENTE (Property 14).
//
// -------------------------------------------------------------------------
// GENERACIÓN DE CASOS (comparten estructura con expanded.property.test.ts)
// -------------------------------------------------------------------------
// Se parte de un MapData de `arbitraryValidMap` (siempre `loadMap ok: true`).
// Primero se fija la Etapa k (derivada de la semilla), y las LÍNEAS del jugador
// se generan como CAMINATAS por Avenidas EXISTENTES RESTRINGIDAS A G[V_k]: cada
// Línea arranca en una Estación de V_k y salta a vecinos reales que TAMBIÉN
// estén en V_k (stage ≤ k), de modo que todo par consecutivo es una Avenida de
// G[V_k]. Esto es EXACTAMENTE la definición de Línea del Glosario ("Camino o
// ciclo L_j en G[V_k] que recorre solo Avenidas"): una Línea no puede usar
// Estaciones aún no reveladas. La demostración por proyección (design.md,
// Property 13) descansa en esta premisa — proyecta cada arista de viaje de H
// sobre una Avenida de G[V_k] —, así que generar Líneas FUERA de V_k invalidaría
// la hipótesis del teorema, no la implementación. Algunas Líneas se cierran en
// ciclo solo cuando el cierre última-primera también es Avenida (dentro de V_k).
// Los Pasajeros P se generan con `generatePassengers`/`buildSchedule`, que NO
// dependen de las Líneas (Req 8.3): así d*_k y d_H se calculan sobre entradas
// independientes entre sí, y la desigualdad d*_k ≤ d_H NO es tautológica.
//
// -------------------------------------------------------------------------
// POR QUÉ ESTAS PRUEBAS PUEDEN FALLAR (no triviales)
// -------------------------------------------------------------------------
// Property 13 compara DOS cantidades calculadas por caminos de código distintos:
//   - d*_k(p): Dijkstra sobre el subgrafo inducido G[V_k] (dentro de `evaluate`).
//   - d_H(p):  Dijkstra sobre el grafo expandido H (`playerDistToType`).
// Ninguna de las dos "sabe" de la otra. Si `evaluate` calculara mal d*_k (por
// ejemplo, usando aristas fuera de V_k, o un destino de Tipo equivocado), o si
// H modelara mal los viajes/transbordos, aparecería un caso con d_H < d*_k y la
// propiedad fallaría. La demostración por proyección (design.md, Property 13)
// garantiza que esto NO puede ocurrir para una implementación correcta, así que
// un contraejemplo sería un BUG real.
//
// Property 14 se verifica de dos maneras:
//   (a) MONOTONÍA de la regla r↦stars sobre valores de r arbitrarios y ordenados
//       (r1 ≤ r2 ⇒ stars(r1) ≥ stars(r2)), cubriendo explícitamente los tres
//       Umbrales 1.10/1.25/1.50 y sus alrededores. La regla se reconstruye a
//       partir de los Umbrales (ORÁCULO) — ver (c) para evitar la tautología.
//   (b) Igualdad en los Umbrales: r exactamente en 1.10, 1.25 y 1.50 cuenta a
//       favor del Umbral cumplido (3★, 2★, 1★ respectivamente; Req 10.7).
//   (c) ANCLAJE al `evaluate` real: el oráculo de (a)/(b) se valida contra la
//       asignación de Estrellas que produce `evaluate` en escenarios reales
//       (mapas+líneas+pasajeros). Si `evaluate` implementara otra regla de
//       Umbrales, (c) fallaría, de modo que el oráculo no es libre: está atado
//       a la implementación observada. Property 14 queda así anclada a `evaluate`.
//
// fast-check corre numRuns ≥ 100 en cada propiedad, con timeouts holgados.
//
// _Requirements: 11.2, 11.3_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THRESHOLDS, evaluate, type Thresholds } from './evaluate';
import { playerDistToType, type Line } from './expanded';
import { loadMap, type GameMap, type MapData } from './map';
import { buildSchedule, generatePassengers, type Passenger } from './passengers';
import { arbitraryValidMap } from './testing/arbitraries';

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

// ¿Existe la Avenida u-v en el mapa? (adyacencia no dirigida).
function isAvenue(map: GameMap, u: number, v: number): boolean {
  const neighbors = map.adjacency.get(u);
  if (neighbors === undefined) return false;
  for (const edge of neighbors) {
    if (edge.to === v) return true;
  }
  return false;
}

// Construye una Línea como caminata aleatoria por Avenidas EXISTENTES DENTRO DE
// G[V_k]: `allowed` es el conjunto de Estaciones de V_k (stage ≤ k). La Línea
// arranca en una Estación de `allowed` y en cada paso solo salta a vecinos
// reales que también estén en `allowed`. Así toda Estación de la Línea está en
// V_k y todo par consecutivo es una Avenida de G[V_k] (definición de Línea del
// Glosario). `wantClosed` solo cierra en ciclo si el cierre última-primera
// también es Avenida (y ambas Estaciones quedan en V_k por construcción).
function buildLine(
  map: GameMap,
  allowed: ReadonlySet<number>,
  allowedIds: readonly number[],
  id: number,
  startSeed: number,
  stepSeeds: readonly number[],
  wantClosed: boolean,
): Line {
  const start = allowedIds[startSeed % allowedIds.length];
  const stations: number[] = [start];
  let prev = -1;
  let current = start;

  for (const seed of stepSeeds) {
    const neighbors = map.adjacency.get(current) ?? [];
    // Vecinos reales dentro de V_k y distintos de la Estación anterior.
    const candidates = neighbors
      .map((e) => e.to)
      .filter((to) => to !== prev && allowed.has(to));
    if (candidates.length === 0) break; // callejón sin salida: termina la Línea.
    const next = candidates[seed % candidates.length];
    stations.push(next);
    prev = current;
    current = next;
  }

  let closed = false;
  if (wantClosed && stations.length >= 2) {
    const last = stations[stations.length - 1];
    const first = stations[0];
    if (last !== first && isAvenue(map, last, first)) closed = true;
  }

  return { id, color: COLORS[id % COLORS.length], stations, closed };
}

interface LinesSpec {
  startSeed: number;
  stepSeeds: number[];
  wantClosed: boolean;
}

// Caso completo: MapData válido + semilla de Pasajeros + 0..N especificaciones
// de Líneas. Las Líneas se construyen tras cargar el mapa (necesitan adjacency).
const caseArb = arbitraryValidMap({ minStations: 4, maxStations: 12, maxStages: 3 }).chain((data) =>
  fc.record({
    data: fc.constant(data),
    seed: fc.integer({ min: 0, max: 2 ** 31 - 1 }),
    lineSpecs: fc.array(
      fc.record({
        startSeed: fc.nat({ max: 10_000 }),
        stepSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: 0, maxLength: 7 }),
        wantClosed: fc.boolean(),
      }),
      { minLength: 0, maxLength: 4 },
    ),
  }),
);

interface MaterializedCase {
  map: GameMap;
  lines: Line[];
  k: number;
  passengers: Passenger[];
}

// Carga el mapa, elige una Etapa k derivada de la semilla, construye las Líneas
// RESTRINGIDAS a G[V_k] (Estaciones con stage ≤ k) y genera los Pasajeros de k.
function materialize(data: MapData, seed: number, lineSpecs: readonly LinesSpec[]): MaterializedCase {
  const loaded = loadMap(data);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  const map = loaded.map;

  // Etapa k en 1..m, derivada de la semilla para variar entre casos.
  const k = 1 + (seed % map.stageCount);

  // V_k = Estaciones con stage ≤ k. Las Líneas solo pueden usar estas
  // Estaciones (definición de Línea en G[V_k]).
  const allowedIds = map.visibleAt(k).map((s) => s.id);
  const allowed = new Set(allowedIds);

  const lines = lineSpecs.map((spec, i) =>
    buildLine(map, allowed, allowedIds, i, spec.startSeed, spec.stepSeeds, spec.wantClosed),
  );

  const schedule = buildSchedule(map, k);
  const passengers = generatePassengers(seed, map, schedule);

  return { map, lines, k, passengers };
}

// Suma segura que trata Infinity como +∞ (Infinity + x === Infinity en JS).
function safeSum(values: readonly number[]): number {
  let s = 0;
  for (const v of values) s += v;
  return s;
}

// ---------------------------------------------------------------------------
// Property 13 — Validates: Requirements 11.2
// ---------------------------------------------------------------------------
describe('Property 13: Cota inferior y razón ≥ 1 (Task 6.4) — Validates: Requirements 11.2', () => {
  it('por pasajero: d*_k(p) ≤ d_H(p) para cada Pasajero (d_H puede ser ∞)', () => {
    fc.assert(
      fc.property(caseArb, ({ data, seed, lineSpecs }) => {
        const { map, lines, k, passengers } = materialize(data, seed, lineSpecs);

        // Verificación POR PASAJERO: la forma más fuerte e informativa.
        // d*_k(p) se obtiene de `evaluate` con P=[p] (es exactamente el d*_k
        // que usa la suma S*), y d_H(p) de `playerDistToType` (camino de código
        // independiente). La desigualdad debe cumplirse SIEMPRE.
        for (const p of passengers) {
          const single = evaluate([p], map, k, lines, DEFAULT_THRESHOLDS);
          const dStar = single.sStar; // = d*_k(p) (un solo pasajero)
          const dH = playerDistToType(lines, map, p.origin, p.type);

          // d*_k(p) finito y ≥ 1 en un mapa válido con pasajero bien formado
          // (origen en V_k y existe destino del Tipo en V_k). dH puede ser ∞
          // (el jugador no conecta ese viaje): ∞ ≥ d*_k también cumple la cota.
          expect(dStar).toBeLessThanOrEqual(dH);

          // Coherencia extra: el `dist` del Camino_Óptimo coincide con d*_k.
          expect(single.optimalPaths[0]?.dist).toBe(dStar);
        }
      }),
      { numRuns: 200 },
    );
  }, 60_000);

  it('agregado: sStar ≤ sH y, si sStar > 0 y sH finito, r ≥ 1', () => {
    fc.assert(
      fc.property(caseArb, ({ data, seed, lineSpecs }) => {
        const { map, lines, k, passengers } = materialize(data, seed, lineSpecs);

        const result = evaluate(passengers, map, k, lines, DEFAULT_THRESHOLDS);

        // S* ≤ S_H (Infinity se compara correctamente: finito ≤ ∞).
        expect(result.sStar).toBeLessThanOrEqual(result.sH);

        // Si S* > 0 y S_H finito, la razón r = S_H/S* ≥ 1 (con epsilon numérico
        // por el redondeo en coma flotante de la división).
        if (result.sStar > 0 && Number.isFinite(result.sH)) {
          expect(result.r).toBeGreaterThanOrEqual(1 - 1e-9);
        }

        // ORÁCULO INDEPENDIENTE de sStar/sH: recalcular las sumas término a
        // término con `playerDistToType` para d_H y con evaluate([p]) para d*_k,
        // y confirmar que coinciden con lo que `evaluate` reporta en bloque.
        // Esto cierra la posibilidad de que `evaluate` "haga trampa" sumando mal.
        const dStars: number[] = [];
        const dHs: number[] = [];
        for (const p of passengers) {
          dStars.push(evaluate([p], map, k, lines, DEFAULT_THRESHOLDS).sStar);
          dHs.push(playerDistToType(lines, map, p.origin, p.type));
        }
        expect(result.sStar).toBeCloseTo(safeSum(dStars), 6);
        // safeSum(dHs) es ∞ si algún d_H = ∞; result.sH también debe serlo.
        if (Number.isFinite(safeSum(dHs))) {
          expect(result.sH).toBeCloseTo(safeSum(dHs), 6);
        } else {
          expect(result.sH).toBe(Infinity);
        }
      }),
      { numRuns: 200 },
    );
  }, 60_000);

  it('casos con d_H = ∞ no rompen la cota (∞ ≥ d*_k)', () => {
    // Fuerza escenarios con algún pasajero de d_H = ∞: Líneas vacías o que no
    // cubren a todos los orígenes. Con lineSpecs = [] (sin Líneas) todo d_H es
    // ∞, y la cota debe seguir cumpliéndose con d*_k finito.
    fc.assert(
      fc.property(
        arbitraryValidMap({ minStations: 4, maxStations: 10, maxStages: 3 }),
        fc.integer({ min: 0, max: 2 ** 31 - 1 }),
        (data, seed) => {
          const { map, lines, k, passengers } = materialize(data, seed, []); // SIN Líneas
          fc.pre(passengers.length >= 1);

          const result = evaluate(passengers, map, k, lines, DEFAULT_THRESHOLDS);
          // Sin Líneas, todo d_H = ∞ ⇒ S_H = ∞ y r = ∞ ⇒ 0★ (Req 10.8).
          expect(result.sH).toBe(Infinity);
          expect(result.stars).toBe(0);
          // La cota se mantiene: S* (finito) ≤ S_H (∞).
          expect(result.sStar).toBeLessThanOrEqual(result.sH);
          for (const p of passengers) {
            expect(playerDistToType(lines, map, p.origin, p.type)).toBe(Infinity);
          }
        },
      ),
      { numRuns: 120 },
    );
  }, 60_000);
});

// ---------------------------------------------------------------------------
// Property 14 — Validates: Requirements 11.3
// ---------------------------------------------------------------------------
//
// ORÁCULO de la regla r↦stars, reconstruido desde los Umbrales (design.md,
// Req 10.6-10.8). La igualdad con un Umbral cuenta a favor (Req 10.7); un r no
// finito (∞) da 0★ (Req 10.8). Este oráculo se ANCLA a `evaluate` en el test
// (c): si `evaluate` usara otra regla, el anclaje fallaría.
function starsForR(r: number, t: Thresholds): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(r)) return 0;
  if (r <= t.three) return 3;
  if (r <= t.two) return 2;
  if (r <= t.one) return 1;
  return 0;
}

describe('Property 14: Monotonía de las Estrellas (Task 6.4) — Validates: Requirements 11.3', () => {
  it('(a) r ↦ stars es NO CRECIENTE: r1 ≤ r2 ⇒ stars(r1) ≥ stars(r2)', () => {
    const { three, two, one } = DEFAULT_THRESHOLDS;
    // Generador de r "interesantes": valores ≥ 1 arbitrarios MÁS los Umbrales y
    // sus alrededores (± epsilon), para ejercitar las fronteras 1.10/1.25/1.50.
    const rArb = fc.oneof(
      fc.double({ min: 1, max: 5, noNaN: true }),
      fc.constantFrom(
        three,
        two,
        one,
        three - 1e-6,
        three + 1e-6,
        two - 1e-6,
        two + 1e-6,
        one - 1e-6,
        one + 1e-6,
        1,
        Infinity,
      ),
    );

    fc.assert(
      fc.property(rArb, rArb, (a, b) => {
        const r1 = Math.min(a, b);
        const r2 = Math.max(a, b); // r1 ≤ r2
        const s1 = starsForR(r1, DEFAULT_THRESHOLDS);
        const s2 = starsForR(r2, DEFAULT_THRESHOLDS);
        // NO creciente: a mayor r, nunca más Estrellas.
        expect(s1).toBeGreaterThanOrEqual(s2);
      }),
      { numRuns: 500 },
    );
  });

  it('(b) igualdad en los Umbrales cuenta a favor (Req 10.7): 1.10→3★, 1.25→2★, 1.50→1★', () => {
    expect(starsForR(DEFAULT_THRESHOLDS.three, DEFAULT_THRESHOLDS)).toBe(3);
    expect(starsForR(DEFAULT_THRESHOLDS.two, DEFAULT_THRESHOLDS)).toBe(2);
    expect(starsForR(DEFAULT_THRESHOLDS.one, DEFAULT_THRESHOLDS)).toBe(1);
    // Justo por encima de cada Umbral baja un escalón.
    expect(starsForR(DEFAULT_THRESHOLDS.three + 1e-9, DEFAULT_THRESHOLDS)).toBe(2);
    expect(starsForR(DEFAULT_THRESHOLDS.two + 1e-9, DEFAULT_THRESHOLDS)).toBe(1);
    expect(starsForR(DEFAULT_THRESHOLDS.one + 1e-9, DEFAULT_THRESHOLDS)).toBe(0);
    // r = 1 (óptimo perfecto) ⇒ 3★; r = ∞ ⇒ 0★.
    expect(starsForR(1, DEFAULT_THRESHOLDS)).toBe(3);
    expect(starsForR(Infinity, DEFAULT_THRESHOLDS)).toBe(0);
  });

  it('(c) ANCLAJE: las Estrellas de `evaluate` coinciden con el oráculo starsForR(r)', () => {
    // En escenarios REALES, `evaluate` produce (r, stars). El oráculo aplicado a
    // ese mismo r debe dar las mismas stars. Esto ata la regla del oráculo a la
    // implementación de `evaluate`: si divergieran, (a)/(b) no serían válidos.
    fc.assert(
      fc.property(caseArb, ({ data, seed, lineSpecs }) => {
        const { map, lines, k, passengers } = materialize(data, seed, lineSpecs);
        const result = evaluate(passengers, map, k, lines, DEFAULT_THRESHOLDS);
        expect(result.stars).toBe(starsForR(result.r, DEFAULT_THRESHOLDS));
      }),
      { numRuns: 200 },
    );
  }, 60_000);

  it('(c2) ANCLAJE de monotonía en `evaluate`: a más Líneas, r no aumenta y stars no baja', () => {
    // Añadir una Línea NUEVA que solo comparte una Estación con las existentes
    // (solo transbordos de Peso 0) nunca aumenta ningún d_H (ver Property 6),
    // así S_H no sube, r = S_H/S* no sube y las Estrellas NO decrecen: monotonía
    // de r↦stars observada directamente sobre la salida de `evaluate`.
    fc.assert(
      fc.property(caseArb, fc.nat({ max: 10_000 }), ({ data, seed, lineSpecs }, pickSeed) => {
        const { map, lines, k, passengers } = materialize(data, seed, lineSpecs);
        const withStations = lines.filter((l) => l.stations.length >= 1);
        fc.pre(withStations.length >= 1);

        const host = withStations[pickSeed % withStations.length];
        const shared = host.stations[pickSeed % host.stations.length];
        const extra: Line = {
          id: lines.length,
          color: COLORS[lines.length % COLORS.length],
          stations: [shared], // una sola Estación: solo transbordos de Peso 0.
          closed: false,
        };

        const before = evaluate(passengers, map, k, lines, DEFAULT_THRESHOLDS);
        const after = evaluate(passengers, map, k, [...lines, extra], DEFAULT_THRESHOLDS);

        // d*_k no depende de las Líneas ⇒ sStar idéntico.
        expect(after.sStar).toBeCloseTo(before.sStar, 6);
        // S_H no sube ⇒ r no sube (Infinity se compara bien).
        expect(after.sH).toBeLessThanOrEqual(before.sH);
        // Estrellas NO decrecen (r no creciente ⇒ stars no decreciente).
        expect(after.stars).toBeGreaterThanOrEqual(before.stars);
      }),
      { numRuns: 150 },
    );
  }, 60_000);
});
