// core/expanded.playerpath.property.test.ts — Prueba de propiedad de la ruta
// del jugador en H (Task 5.4).
//
// **Property 7: La ruta del jugador es consistente con su distancia**
// **Validates: Requirements 5.5, 5.7**
//
// `playerPathToType(lines, map, source, type)` reconstruye el camino mínimo en
// H desde `source` hasta la Estación de Tipo `type` más cercana de la red del
// jugador y lo PROYECTA a ids de Estación (colapsando los transbordos de coste
// 0). La propiedad que se verifica relaciona esa ruta con la distancia
// `playerDistToType(...)` (d_H):
//
//   (1) Si d_H es FINITA:
//        - la ruta NO es null;
//        - empieza en `source`;
//        - termina en una Estación de Tipo `type`;
//        - el PESO del camino proyectado — la suma de w(map, a, b) sobre pares
//          consecutivos de Estaciones — es EXACTAMENTE d_H. (Los tramos de
//          viaje aportan su Peso w y los transbordos aportan 0 y se colapsan,
//          así que al proyectar no se pierde ni se añade peso.)
//   (2) Si d_H es ∞ (o `source` no está en ninguna Línea): la ruta es null.
//
// GENERACIÓN DE LÍNEAS VÁLIDAS. Se replica el patrón de
// `expanded.property.test.ts`: a partir de un MapData de `arbitraryValidMap`
// (siempre válido por construcción) se cargan con `loadMap` y cada Línea es una
// caminata aleatoria por Avenidas EXISTENTES (`map.adjacency`), de modo que
// todo par consecutivo de la Línea es una Avenida del grafo completo. Algunas
// Líneas se cierran solo cuando el cierre última-primera es Avenida real.
//
// `fc.pre` se usa para equilibrar los casos: se exige que `source` esté en
// alguna Línea y, dentro de cada ejecución, se ejercitan tanto pares
// (source, type) con d_H finita como pares inalcanzables (d_H = ∞), sin
// descartar el caso entero.
//
// _Requirements: 5.5, 5.7_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { playerDistToType, playerPathToType, type Line } from './expanded';
import { loadMap, type GameMap, type MapData, type ShapeType } from './map';
import { arbitraryValidMap } from './testing/arbitraries';

const SHAPE_TYPES: readonly ShapeType[] = ['circle', 'square', 'triangle', 'star', 'diamond'];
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

// Peso de la Avenida u-v, o `undefined` si u-v no es Avenida real.
function avenueWeight(map: GameMap, u: number, v: number): number | undefined {
  const neighbors = map.adjacency.get(u);
  if (neighbors === undefined) return undefined;
  for (const edge of neighbors) {
    if (edge.to === v) return edge.w;
  }
  return undefined;
}

// Construye una Línea como caminata aleatoria por Avenidas EXISTENTES. Igual
// patrón que en `expanded.property.test.ts` (Task 5.3).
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
    const candidates = neighbors.map((e) => e.to).filter((to) => to !== prev);
    if (candidates.length === 0) break;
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

// Caso completo: MapData válido + especificación de 1..N Líneas. Se fuerza al
// menos una Línea para que existan orígenes posibles dentro de la red.
const caseArb = arbitraryValidMap({ minStations: 4, maxStations: 12, maxStages: 3 }).chain((data) =>
  fc.record({
    data: fc.constant(data),
    lineSpecs: fc.array(
      fc.record({
        startSeed: fc.nat({ max: 10_000 }),
        stepSeeds: fc.array(fc.nat({ max: 10_000 }), { minLength: 0, maxLength: 7 }),
        wantClosed: fc.boolean(),
      }),
      { minLength: 1, maxLength: 4 },
    ),
  }),
);

function materialize(data: MapData, lineSpecs: readonly LinesSpec[]): { map: GameMap; lines: Line[] } {
  const loaded = loadMap(data);
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('mapa inválido inesperado');
  const map = loaded.map;
  const lines = lineSpecs.map((spec, i) =>
    buildLine(map, i, spec.startSeed, spec.stepSeeds, spec.wantClosed),
  );
  return { map, lines };
}

// Peso total del camino proyectado: suma de w(map, a, b) sobre pares
// consecutivos de Estaciones. Como todo par consecutivo de la ruta proviene de
// una arista de viaje de alguna Línea (Avenida real), `avenueWeight` siempre
// está definido; si no lo estuviera, lo señalamos como ∞ para que el test falle.
function projectedPathWeight(map: GameMap, path: readonly number[]): number {
  let total = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const w = avenueWeight(map, path[i], path[i + 1]);
    if (w === undefined) return Infinity; // par no-Avenida ⇒ delata un bug.
    total += w;
  }
  return total;
}

describe('Property 7: La ruta del jugador es consistente con su distancia (Task 5.4) — Validates: Requirements 5.5, 5.7', () => {
  it('d_H finita ⇒ ruta no null que empieza en source, termina en el Tipo y pesa d_H; d_H ∞ ⇒ null', () => {
    let finiteChecked = 0;
    let infiniteChecked = 0;

    fc.assert(
      fc.property(caseArb, ({ data, lineSpecs }) => {
        const { map, lines } = materialize(data, lineSpecs);

        // Estaciones que aparecen en alguna Línea: únicos orígenes con sentido.
        const inLines = new Set<number>();
        for (const l of lines) for (const s of l.stations) inLines.add(s);
        // El generador fuerza >= 1 Línea con >= 1 Estación ⇒ inLines no vacío.
        fc.pre(inLines.size >= 1);

        for (const source of inLines) {
          for (const type of SHAPE_TYPES) {
            const dH = playerDistToType(lines, map, source, type);
            const path = playerPathToType(lines, map, source, type);

            if (Number.isFinite(dH)) {
              finiteChecked++;
              // (1) Ruta presente y bien formada.
              expect(path).not.toBeNull();
              const p = path as number[];
              expect(p.length).toBeGreaterThanOrEqual(1);
              // Empieza en source.
              expect(p[0]).toBe(source);
              // Termina en una Estación del Tipo buscado.
              const endData = map.stations.get(p[p.length - 1]);
              expect(endData).toBeDefined();
              expect((endData as { type: ShapeType }).type).toBe(type);
              // Sin repeticiones consecutivas (transbordos colapsados).
              for (let i = 0; i + 1 < p.length; i++) expect(p[i]).not.toBe(p[i + 1]);
              // El peso del camino proyectado es EXACTAMENTE d_H.
              expect(projectedPathWeight(map, p)).toBe(dH);
            } else {
              infiniteChecked++;
              // (2) Inalcanzable ⇒ ruta null.
              expect(path).toBeNull();
            }
          }
        }
      }),
      { numRuns: 200 },
    );

    // Equilibrio de casos: aseguramos haber ejercitado AMBAS ramas a lo largo
    // de la ejecución (rutas finitas y pares inalcanzables).
    expect(finiteChecked).toBeGreaterThan(0);
    expect(infiniteChecked).toBeGreaterThan(0);
  }, 60_000);
});
