// core/evaluate.ts — Evaluación y estrellas (Req 10).
//
// El Evaluator compara la red del jugador contra el óptimo. Por cada Pasajero
// p = (origin s, type θ) calcula:
//
//   - d*_k(s, θ): distancia mínima en el subgrafo inducido G[V_k] desde s hasta
//     CUALQUIER Estación de Tipo θ que esté en V_k (Dijkstra genérico, Req 10.2).
//   - d_H(s, θ): distancia real del pasajero por la red trazada H, vía
//     `playerDistToType` (Req 10.3).
//
// Luego S* = Σ d*_k y S_H = Σ d_H sobre TODOS los Pasajeros de P, entregados o
// no (Req 10.4), r = S_H / S* (Req 10.5) y las Estrellas por Umbrales (Req 10.6).
//
// MODELO DE G[V_k] (Req 10.2):
//   V_k = { Estaciones con stage <= k } = `map.visibleAt(k)`. Las aristas son
//   las Avenidas con AMBOS extremos en V_k. Se construye un `Graph<number>`
//   (el nodo es el id de Estación) a partir de `map.adjacency`, filtrando cada
//   lista de vecinos para conservar solo los que pertenecen a V_k. La `key` es
//   el id en texto, que da identidad y desempate determinista para el Dijkstra.
//
// MEMOIZACIÓN (Req 10.12):
//   d*_k y d_H dependen SOLO de (origin, type). Con hasta 4000 Pasajeros hay
//   muchos (origin, type) repetidos, así que se cachea por la clave
//   `${origin}:${type}`:
//     - `dStarCache`:  (origin,type) -> { dist, path } de d*_k.
//     - `dHCache`:     (origin,type) -> d_H.
//   Además `dijkstraByOrigin` cachea el `DijkstraResult` de G[V_k] por origin:
//   un solo Dijkstra por Estación de origen sirve para todos sus Tipos y para
//   reconstruir el Camino_Óptimo con `pathTo`.
//
// ESTRELLAS (Req 10.6-10.9):
//   - P vacío  => S*=0, S_H=0, r=1, 3★ SIN dividir (Req 10.9, y nota: cada
//     d*_k >= 1, así que S* = 0 ⇔ P = ∅).
//   - algún d_H = ∞ => S_H = ∞, r = ∞, 0★ (Req 10.8).
//   - r finito  => r<=three:3; else r<=two:2; else r<=one:1; else 0. La igualdad
//     en el Umbral cuenta a favor del Umbral cumplido (Req 10.7).
//   Las Estrellas NO usan Entregados ni tiempos de espera (Req 10.11).
//
// ENTREGADOS (`delivered`):
//   En Modo_Evaluación `evaluate` no simula, así que no conoce los Entregados.
//   Es un dato informativo (Req 10.11 prohíbe usarlo para las Estrellas). Se
//   expone como parámetro opcional `delivered` (0 por defecto) para que la
//   simulación (Task 7+) lo rellene al llamar a `evaluate`. Nunca interviene en
//   el cálculo de r ni de las Estrellas.

import type { Graph } from './dijkstra';
import { dijkstra, pathTo } from './dijkstra';
import type { GameMap, ShapeType } from './map';
import type { Line } from './expanded';
import { playerDistToType } from './expanded';
import type { Passenger } from './passengers';

export interface Thresholds {
  three: number; // r <= three  => 3★
  two: number; // r <= two    => 2★
  one: number; // r <= one    => 1★
}

// Umbrales iniciales (Req 10.6): 3★ para r ≤ 1,10; 2★ para r ≤ 1,25; 1★ para
// r ≤ 1,50; 0★ para un r mayor. Son los Umbrales del modo CLÁSICO (sin
// Red_Referencia).
export const DEFAULT_THRESHOLDS: Thresholds = { three: 1.1, two: 1.25, one: 1.5 };

// Umbrales del MODO REFERENCIA (optimo-referencia, Req 3.1, 3.3). Cuando el
// óptimo es una red FACTIBLE (S* = S_ref) el cociente r se compara contra una
// red diseñada a mano. Umbrales EXIGENTES (ajuste de balance): 3★ solo si tu red
// queda a lo sumo 1,2× por encima de la referencia (r ≤ 1,2), lo que obliga a
// trazar casi tan bien como la red de referencia; 2★ para r ≤ 1,6; 1★ para
// r ≤ 2,2; 0★ para un r mayor. Se usan por defecto en la rama CON referencia
// cuando el llamador no pasa `thresholds` explícito.
export const REFERENCE_THRESHOLDS: Thresholds = { three: 1.2, two: 1.6, one: 2.2 };

// Opciones de `evaluate` (optimo-referencia, Req 1.2-1.4). Agrupadas en un
// objeto opcional AL FINAL de la firma para no desplazar los parámetros
// posicionales existentes: todas las llamadas actuales siguen compilando y
// dando el mismo resultado.
export interface EvaluateOptions {
  /**
   * Red de referencia FACTIBLE (≤ MAX_LINES líneas). Si se pasa, el óptimo deja
   * de ser `Σ d*_k` y pasa a `S* = S_ref = Σ playerDistToType(reference, …)`,
   * la MISMA métrica que S_H. Si queda `undefined`, el comportamiento es el
   * clásico e idéntico al previo a esta feature.
   */
  reference?: readonly Line[];
}

export interface OptimalPath {
  passengerId: number;
  path: number[]; // ids de Estación en G[V_k], de origen a destino del Tipo θ
  dist: number; // Peso total del camino = d*_k del Pasajero
}

export interface EvalResult {
  sStar: number; // S* = Σ d*_k (clásico) o S_ref = Σ d_ref (modo referencia)
  sH: number; // S_H = Σ d_H (∞ si algún d_H = ∞)
  r: number; // S_H / S* (1 si P vacío; ∞ si algún d_H = ∞; 0 si S* = ∞ y S_H finito)
  stars: 0 | 1 | 2 | 3;
  optimalPaths: OptimalPath[]; // vacío en modo referencia (no hay Camino_Óptimo de Dijkstra)
  delivered: number; // informativo; lo rellena la simulación (no afecta estrellas)
  usedReference: boolean; // true si sStar = S_ref (se evaluó con Red_Referencia)
}

// Clave de memoización de (origin, type).
function pairKey(origin: number, type: ShapeType): string {
  return `${origin}:${type}`;
}

// Construye G[V_k] como `Graph<number>` (nodo = id de Estación). Solo se
// conservan las Avenidas cuyos dos extremos están en V_k.
function buildInducedGraph(map: GameMap, k: number): { graph: Graph<number>; inStage: Set<number> } {
  const inStage = new Set<number>();
  for (const s of map.visibleAt(k)) inStage.add(s.id);

  // Precomputa la adyacencia filtrada por V_k para no re-filtrar en cada
  // llamada a `neighbors` durante el Dijkstra.
  const adjacency = new Map<number, Array<{ to: number; w: number }>>();
  for (const id of inStage) {
    const neighbors = map.adjacency.get(id) ?? [];
    const kept: Array<{ to: number; w: number }> = [];
    for (const edge of neighbors) {
      if (inStage.has(edge.to)) kept.push({ to: edge.to, w: edge.w });
    }
    adjacency.set(id, kept);
  }

  const graph: Graph<number> = {
    neighbors(node: number): ReadonlyArray<{ to: number; w: number }> {
      return adjacency.get(node) ?? [];
    },
    key(node: number): string {
      return String(node);
    },
  };
  return { graph, inStage };
}

// Asigna Estrellas a partir de r (Req 10.6-10.8). Un r no finito (∞ por algún
// d_H = ∞) da 0★. La igualdad con un Umbral cuenta a favor (Req 10.7).
function starsFor(r: number, thresholds: Thresholds): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(r)) return 0;
  if (r <= thresholds.three) return 3;
  if (r <= thresholds.two) return 2;
  if (r <= thresholds.one) return 1;
  return 0;
}

// evaluate(P, map, k, lines, thresholds, delivered, options) — Req 10.1 y
// optimo-referencia Req 1.
//
// Devuelve S*, S_H, r, las Estrellas y un Camino_Óptimo por cada Pasajero.
// `delivered` es informativo (0 por defecto) y no influye en las Estrellas.
//
// MODO (optimo-referencia):
//   - `options.reference === undefined` (por defecto): modo CLÁSICO. `sStar` se
//     calcula con `dStar` (Dijkstra sobre G[V_k]); `optimalPaths` se rellena;
//     `usedReference = false`. Idéntico al comportamiento previo a la feature.
//   - `options.reference` presente: modo REFERENCIA. `sStar = S_ref =
//     Σ playerDistToType(reference, map, origin, type)` (la MISMA métrica que
//     S_H, solo cambia la red); `optimalPaths = []` (en este modo el óptimo es
//     la red de referencia, no un Camino_Óptimo de Dijkstra); `usedReference =
//     true`.
//
// UMBRALES: si el llamador NO pasa `thresholds` (queda `undefined`), se usa
// `REFERENCE_THRESHOLDS` en el modo referencia y `DEFAULT_THRESHOLDS` en el
// clásico. Si lo pasa explícito, se respeta en ambos modos.
//
// CASO BORDE d_ref = ∞: si algún Pasajero no tiene ruta en la referencia,
// `S_ref = Infinity`. Con S_H finito, `r = sH / Infinity = 0` (el jugador es
// "infinitamente mejor" que una referencia imposible), que `starsFor` traduce a
// 3★ (r ≤ three). Esta convención se documenta en Req 4.3 y la validación de
// guardado la debe prevenir.
export function evaluate(
  P: readonly Passenger[],
  map: GameMap,
  k: number,
  lines: readonly Line[],
  thresholds?: Thresholds,
  delivered = 0,
  options: EvaluateOptions = {},
): EvalResult {
  const reference = options.reference;
  const usedReference = reference !== undefined;
  // Resolución del default de thresholds según el modo (optimo-referencia Req
  // 3.1, 3.2): referencia ⇒ REFERENCE_THRESHOLDS; clásico ⇒ DEFAULT_THRESHOLDS.
  const resolvedThresholds =
    thresholds ?? (usedReference ? REFERENCE_THRESHOLDS : DEFAULT_THRESHOLDS);

  // P vacío: S*=0, S_H=0, r=1, 3★ sin dividir (Req 10.9), en AMBOS modos.
  if (P.length === 0) {
    return { sStar: 0, sH: 0, r: 1, stars: 3, optimalPaths: [], delivered, usedReference };
  }

  // Rama CON referencia (optimo-referencia Req 1.2, 1.3): S_ref y S_H usan la
  // misma función `playerDistToType`, solo cambiando la red de líneas. No se
  // construye G[V_k] ni se corre Dijkstra para el óptimo.
  if (reference !== undefined) {
    const dRefCache = new Map<string, number>();
    const dHCache = new Map<string, number>();

    const dRef = (origin: number, type: ShapeType): number => {
      const cacheKey = pairKey(origin, type);
      const cached = dRefCache.get(cacheKey);
      if (cached !== undefined) return cached;
      const value = playerDistToType(reference, map, origin, type);
      dRefCache.set(cacheKey, value);
      return value;
    };
    const dHRef = (origin: number, type: ShapeType): number => {
      const cacheKey = pairKey(origin, type);
      const cached = dHCache.get(cacheKey);
      if (cached !== undefined) return cached;
      const value = playerDistToType(lines, map, origin, type);
      dHCache.set(cacheKey, value);
      return value;
    };

    let sStar = 0; // = S_ref
    let sH = 0;
    for (const p of P) {
      sStar += dRef(p.origin, p.type); // Infinity + x === Infinity, propaga el ∞.
      sH += dHRef(p.origin, p.type);
    }

    // r = S_H / S_ref. Si S_ref = ∞ y S_H finito ⇒ r = 0 (jugador mejor que una
    // referencia imposible). Si S_H = ∞ ⇒ r = ∞ ⇒ 0★. Si ambos ∞ ⇒ r = NaN ⇒
    // `starsFor` da 0★ (NaN no es finito).
    const r = sH / sStar;
    const stars = starsFor(r, resolvedThresholds);
    return { sStar, sH, r, stars, optimalPaths: [], delivered, usedReference: true };
  }

  const { graph, inStage } = buildInducedGraph(map, k);

  // Caches de memoización (Req 10.12).
  const dijkstraByOrigin = new Map<number, ReturnType<typeof dijkstra<number>>>();
  const dStarCache = new Map<string, { dist: number; path: number[] }>();
  const dHCache = new Map<string, number>();

  // d*_k(s, θ): mínimo sobre las Estaciones de Tipo θ en V_k, con su camino.
  // Un solo Dijkstra por `origin` sirve para todos sus Tipos (cacheado).
  const dStar = (origin: number, type: ShapeType): { dist: number; path: number[] } => {
    const cacheKey = pairKey(origin, type);
    const cached = dStarCache.get(cacheKey);
    if (cached !== undefined) return cached;

    let result = dijkstraByOrigin.get(origin);
    if (result === undefined) {
      // Si el origen no está en V_k no hay aristas desde él; Dijkstra devuelve
      // solo el propio origen a distancia 0. El resultado se cachea igual.
      result = dijkstra(graph, origin);
      dijkstraByOrigin.set(origin, result);
    }

    // Busca el destino de Tipo θ en V_k con menor distancia.
    let bestDist = Infinity;
    let bestTarget: number | undefined;
    for (const id of inStage) {
      const station = map.stations.get(id);
      if (station === undefined || station.type !== type) continue;
      const d = result.dist.get(String(id));
      if (d !== undefined && d < bestDist) {
        bestDist = d;
        bestTarget = id;
      }
    }

    // Reconstruye el Camino_Óptimo hacia el destino que logra el mínimo. Si no
    // hay destino alcanzable (no debería ocurrir con un mapa válido y un
    // Pasajero bien formado), se devuelve camino vacío y distancia ∞.
    let path: number[] = [];
    if (bestTarget !== undefined) {
      path = pathTo(graph, result, bestTarget) ?? [];
    }
    const value = { dist: bestDist, path };
    dStarCache.set(cacheKey, value);
    return value;
  };

  // d_H(s, θ): distancia real del pasajero por H (Req 10.3), cacheada.
  const dH = (origin: number, type: ShapeType): number => {
    const cacheKey = pairKey(origin, type);
    const cached = dHCache.get(cacheKey);
    if (cached !== undefined) return cached;
    const value = playerDistToType(lines, map, origin, type);
    dHCache.set(cacheKey, value);
    return value;
  };

  let sStar = 0;
  let sH = 0;
  const optimalPaths: OptimalPath[] = [];

  for (const p of P) {
    const star = dStar(p.origin, p.type);
    sStar += star.dist;
    optimalPaths.push({ passengerId: p.id, path: star.path, dist: star.dist });

    sH += dH(p.origin, p.type); // Infinity + x === Infinity, propaga el ∞.
  }

  // r = S_H / S* (Req 10.5). P no es vacío aquí, y cada d*_k >= 1 (ver nota del
  // Req 10), así que S* >= |P| > 0: la división está definida. Si algún d_H = ∞
  // entonces S_H = ∞ y r = ∞, lo que `starsFor` traduce a 0★ (Req 10.8).
  const r = sH / sStar;
  const stars = starsFor(r, resolvedThresholds);

  return { sStar, sH, r, stars, optimalPaths, delivered, usedReference: false };
}
