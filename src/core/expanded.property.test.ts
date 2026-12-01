// core/expanded.property.test.ts — Pruebas de propiedad del grafo expandido H (Task 5.3).
//
// **Property 6: El transbordo no cuesta** — **Validates: Requirements 9.3**
// **Property 7: Origen sin Líneas es inalcanzable** — **Validates: Requirements 9.6**
//
// Property 6 (Req 9.3). Se verifica de DOS formas complementarias, ambas sobre
// redes de Líneas generadas aleatoriamente:
//   (a) Inspección estructural: en `buildExpanded(lines, map)`, toda arista
//       entre dos nodos de la MISMA Estación v y Líneas distintas j ≠ l tiene
//       Peso 0. Es la codificación directa del criterio "Transbordo de costo 0".
//   (b) Monotonía: un Transbordo nunca empeora la distancia real del pasajero.
//       Añadir una Línea que SOLO comparte Estaciones con las ya trazadas (y
//       por tanto solo crea aristas de transbordo, de Peso 0) no puede AUMENTAR
//       ninguna d_H respecto a la red sin esa Línea; los transbordos solo pueden
//       ayudar o ser neutros. Aquí se añade una Línea de una sola Estación `v`
//       (v ya presente en otra Línea): no aporta aristas de viaje nuevas, solo
//       transbordos de Peso 0, así que toda d_H debe quedar igual o menor.
//
// Property 7 (Req 9.6). Para toda red de Líneas generada, toda Estación `s` que
// NO aparece en ninguna Línea y todo Tipo θ, `playerDistToType` devuelve ∞.
//
// GENERACIÓN DE LÍNEAS VÁLIDAS. Se parte de un MapData de `arbitraryValidMap`
// y se carga con `loadMap` (siempre `ok: true` por construcción del generador).
// Cada Línea es un CAMINO que recorre Avenidas EXISTENTES: se toma una Estación
// inicial y se hace una caminata aleatoria siguiendo `map.adjacency` (cada paso
// salta a un vecino real), de modo que todo par consecutivo de la Línea es una
// Avenida del mapa (Req 15). Algunas Líneas se marcan `closed` solo cuando el
// cierre (última con primera) también es una Avenida real, para que el ciclo
// tenga sentido. Se generan de 0 a varias Líneas por caso.
//
// fast-check corre numRuns ≥ 100 y cada propiedad lleva un timeout holgado.
//
// _Requirements: 9.3, 9.6_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildExpanded, playerDistToType, type Line } from './expanded';
import { loadMap, type GameMap, type MapData, type ShapeType } from './map';
import { arbitraryValidMap } from './testing/arbitraries';

const SHAPE_TYPES: readonly ShapeType[] = ['circle', 'square', 'triangle', 'star', 'diamond'];

// ¿Existe la Avenida u-v en el mapa? (adyacencia no dirigida).
function isAvenue(map: GameMap, u: number, v: number): boolean {
  const neighbors = map.adjacency.get(u);
  if (neighbors === undefined) return false;
  for (const edge of neighbors) {
    if (edge.to === v) return true;
  }
  return false;
}

// Construye una Línea como caminata aleatoria por Avenidas EXISTENTES.
//
//   - `startSeed` elige la Estación inicial entre todas las del mapa.
//   - En cada paso se mira a los vecinos reales (map.adjacency) y se elige uno
//     con `stepSeeds`. Así cada par consecutivo de la Línea es una Avenida.
//   - Se evita repetir la Estación inmediatamente anterior (para que la
//     caminata avance) pero se permite revisitar otras (caminos no simples).
//   - `wantClosed` solo produce `closed: true` si el cierre última-primera es
//     también una Avenida real y la Línea tiene ≥ 2 Estaciones distintas.
function buildLine(
  map: GameMap,
  id: number,
  startSeed: number,
  stepSeeds: readonly number[],
  wantClosed: boolean,
): Line {
  const ids = [...map.stations.keys()];
  const start = ids[startSeed % ids.length];
  const stations: number[] = [start];
  let prev = -1;
  let current = start;

  for (const seed of stepSeeds) {
    const neighbors = map.adjacency.get(current) ?? [];
    // Candidatos: vecinos reales distintos de la Estación inmediata anterior.
    const candidates = neighbors.map((e) => e.to).filter((to) => to !== prev);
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

const COLORS = ['#e11', '#1a1', '#11e', '#ee1', '#e1e', '#1ee'] as const;

// Especificación de una red de Líneas sobre un mapa dado.
interface LinesSpec {
  startSeed: number;
  stepSeeds: number[];
  wantClosed: boolean;
}

// Caso completo: un MapData válido + especificación de 0..N Líneas.
const caseArb = arbitraryValidMap({ minStations: 4, maxStations: 12, maxStages: 3 }).chain((data) =>
  fc.record({
    data: fc.constant(data),
    lineSpecs: fc.array(
      fc.record({
        startSeed: fc.nat({ max: 10_000 }),
        // Hasta 7 pasos de caminata: Líneas de 1 a 8 Estaciones aprox.
        stepSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: 0, maxLength: 7 }),
        wantClosed: fc.boolean(),
      }),
      { minLength: 0, maxLength: 4 },
    ),
  }),
);

// Materializa un caso: carga el mapa y construye las Líneas sobre Avenidas reales.
function materialize(data: MapData, lineSpecs: readonly LinesSpec[]): { map: GameMap; lines: Line[] } {
  const loaded = loadMap(data);
  // El generador garantiza mapas válidos; si algo cambiara, el test lo delata.
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  const map = loaded.map;
  const lines = lineSpecs.map((spec, i) =>
    buildLine(map, i, spec.startSeed, spec.stepSeeds, spec.wantClosed),
  );
  return { map, lines };
}

describe('Property 6: El transbordo no cuesta (Task 5.3) — Validates: Requirements 9.3', () => {
  it('(a) toda arista de transbordo (v,j)-(v,l) de H tiene Peso 0', () => {
    fc.assert(
      fc.property(caseArb, ({ data, lineSpecs }) => {
        const { map, lines } = materialize(data, lineSpecs);
        const graph = buildExpanded(lines, map);

        // Recorre todos los nodos reales (v, j) y sus aristas. Una arista hacia
        // (v, l) con la MISMA Estación y Línea distinta es un transbordo: su
        // Peso debe ser exactamente 0. (Las aristas de viaje van entre
        // Estaciones distintas de una misma Línea.)
        let transferEdges = 0;
        for (const line of lines) {
          for (const station of line.stations) {
            const node = { station, line: line.id };
            for (const edge of graph.neighbors(node)) {
              if (edge.to.station === station && edge.to.line !== line.id) {
                expect(edge.w).toBe(0);
                transferEdges++;
              } else {
                // Arista de viaje: entre Estaciones distintas, Peso ≥ 0.
                expect(edge.to.station).not.toBe(station);
              }
            }
          }
        }
        // No se afirma nada sobre transferEdges > 0 (puede no haber Estaciones
        // compartidas); la invariante es sobre CADA transbordo que exista.
        expect(transferEdges).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 200 },
    );
  }, 30_000);

  it('(b) añadir transbordos (Línea que solo comparte una Estación) nunca aumenta d_H', () => {
    fc.assert(
      fc.property(
        caseArb,
        fc.nat({ max: 10_000 }),
        ({ data, lineSpecs }, pickSeed) => {
          const { map, lines } = materialize(data, lineSpecs);
          // Necesitamos al menos una Línea con al menos una Estación para
          // crear un Transbordo compartiendo esa Estación.
          const withStations = lines.filter((l) => l.stations.length >= 1);
          fc.pre(withStations.length >= 1);

          // Estación compartida: una Estación que ya está en alguna Línea.
          const host = withStations[pickSeed % withStations.length];
          const sharedStation = host.stations[pickSeed % host.stations.length];

          // Línea EXTRA de una sola Estación `sharedStation`: no aporta aristas
          // de viaje (una sola Estación), solo transbordos de Peso 0 con las
          // Líneas que ya pasan por `sharedStation`. Los transbordos solo
          // pueden ayudar o ser neutros ⇒ ninguna d_H debe aumentar.
          const extraId = lines.length;
          const extraLine: Line = {
            id: extraId,
            color: COLORS[extraId % COLORS.length],
            stations: [sharedStation],
            closed: false,
          };
          const linesWith = [...lines, extraLine];

          // Compara d_H para todos los orígenes (Estaciones en alguna Línea) y
          // todos los Tipos. Con el Transbordo extra la distancia no sube.
          const originStations = new Set<number>();
          for (const l of lines) for (const s of l.stations) originStations.add(s);

          for (const source of originStations) {
            for (const type of SHAPE_TYPES) {
              const before = playerDistToType(lines, map, source, type);
              const after = playerDistToType(linesWith, map, source, type);
              // after ≤ before (Infinity se compara bien: ∞ ≤ ∞, y nunca sube).
              expect(after).toBeLessThanOrEqual(before);
            }
          }
        },
      ),
      { numRuns: 150 },
    );
  }, 60_000);
});

describe('Property 7: Origen sin Líneas es inalcanzable (Task 5.3) — Validates: Requirements 9.6', () => {
  it('toda Estación fuera de las Líneas da d_H = ∞ para todo Tipo', () => {
    fc.assert(
      fc.property(caseArb, ({ data, lineSpecs }) => {
        const { map, lines } = materialize(data, lineSpecs);

        // Estaciones que SÍ aparecen en alguna Línea.
        const inLines = new Set<number>();
        for (const l of lines) for (const s of l.stations) inLines.add(s);

        // Estaciones del mapa que NO aparecen en ninguna Línea.
        const outside = [...map.stations.keys()].filter((id) => !inLines.has(id));

        // Si todas las Estaciones caen en alguna Línea, este caso no ejercita
        // la propiedad: se descarta para no volverlo trivial.
        fc.pre(outside.length >= 1);

        for (const s of outside) {
          for (const type of SHAPE_TYPES) {
            expect(playerDistToType(lines, map, s, type)).toBe(Infinity);
          }
        }
      }),
      { numRuns: 200 },
    );
  }, 30_000);
});
