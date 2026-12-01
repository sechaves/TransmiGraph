// core/dijkstra.property.test.ts — Prueba de propiedad de Dijkstra (Task 3.3).
//
// **Property 4: Dijkstra minimiza la suma de Pesos**
// **Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5**
//
// Para todo grafo ponderado con Pesos enteros no negativos y todo `source`:
//   - dist(source, source) = 0;
//   - para toda arista u→v (con u alcanzable): dist(v) ≤ dist(u) + w(uv)
//     (desigualdad de relajación; los no alcanzados se tratan como +∞);
//   - si `target` es alcanzable, `pathTo` devuelve un camino que empieza en
//     `source`, termina en `target`, usa solo aristas existentes y cuyo peso
//     total es EXACTAMENTE dist(target);
//   - si `target` es inalcanzable, `dist` no tiene entrada (∞) y `pathTo` da
//     `null`; `distToType(source, [inalcanzables])` da Infinity;
//   - además, como referencia independiente (refuerza Req 7.5), se contrastan
//     las distancias de `dijkstra` contra un Bellman-Ford ingenuo; deben
//     coincidir en todos los nodos.
//
// N = number, key = String(n). Se generan dígrafos aleatorios con pesos enteros
// ≥ 0; incluyen de forma natural nodos inalcanzables (p. ej. nodos sin aristas
// entrantes o componentes separadas). fast-check corre numRuns = 300 (≥ 100).
//
// _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { dijkstra, distToType, pathTo, type Graph } from './dijkstra';

// Una arista dirigida u→v con peso entero ≥ 0.
interface Edge {
  u: number;
  v: number;
  w: number;
}

// Grafo DIRIGIDO sobre N = number a partir de un conjunto de nodos y aristas.
// key = String(n). Las aristas se guardan tal cual (un solo sentido).
function makeDigraph(nodes: readonly number[], edges: readonly Edge[]): Graph<number> {
  const adj = new Map<number, Array<{ to: number; w: number }>>();
  for (const n of nodes) adj.set(n, []);
  for (const e of edges) {
    let list = adj.get(e.u);
    if (list === undefined) {
      list = [];
      adj.set(e.u, list);
    }
    list.push({ to: e.v, w: e.w });
  }
  return {
    neighbors: (node) => adj.get(node) ?? [],
    key: (node) => String(node),
  };
}

// Referencia independiente: Bellman-Ford ingenuo (|V|-1 relajaciones sobre
// todas las aristas). No comparte código con Dijkstra, así que detecta errores
// que la sola desigualdad de relajación no atraparía. Devuelve un Map
// key -> distancia solo para los nodos alcanzables desde `source`.
function bellmanFord(nodes: readonly number[], edges: readonly Edge[], source: number): Map<string, number> {
  const dist = new Map<string, number>();
  dist.set(String(source), 0);
  for (let i = 0; i < nodes.length - 1; i++) {
    let changed = false;
    for (const e of edges) {
      const du = dist.get(String(e.u));
      if (du === undefined) continue;
      const cand = du + e.w;
      const dv = dist.get(String(e.v));
      if (dv === undefined || cand < dv) {
        dist.set(String(e.v), cand);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return dist;
}

// Suma los pesos de las aristas recorridas por `path` en el dígrafo descrito por
// `edges`. Devuelve null si dos nodos consecutivos no están conectados por una
// arista existente (camino inválido). Ante aristas paralelas usa la de menor
// peso, que es la que un camino mínimo elegiría.
function pathWeight(path: readonly number[], edges: readonly Edge[]): number | null {
  let total = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const from = path[i];
    const to = path[i + 1];
    let best = Infinity;
    for (const e of edges) {
      if (e.u === from && e.v === to && e.w < best) best = e.w;
    }
    if (best === Infinity) return null; // arista inexistente
    total += best;
  }
  return total;
}

// Generador de grafos: un conjunto de nodos distintos y un conjunto de aristas
// dirigidas entre esos nodos con pesos enteros ≥ 0. Se eligen los extremos por
// índice dentro de `nodes` para garantizar que toda arista apunta a un nodo
// existente. Los rangos pequeños favorecen contraejemplos legibles y aumentan
// la probabilidad de empates (relevante para Req 7.5) y de nodos inalcanzables.
const graphArb = fc
  .uniqueArray(fc.integer({ min: 0, max: 20 }), { minLength: 1, maxLength: 8 })
  .chain((nodes) =>
    fc.record({
      nodes: fc.constant(nodes),
      edges: fc.array(
        fc.record({
          ui: fc.nat({ max: nodes.length - 1 }),
          vi: fc.nat({ max: nodes.length - 1 }),
          w: fc.nat({ max: 10 }), // peso entero ≥ 0 (Req 7.1)
        }),
        { maxLength: 24 },
      ),
      sourceIndex: fc.nat({ max: nodes.length - 1 }),
    }),
  )
  .map(({ nodes, edges, sourceIndex }) => ({
    nodes,
    edges: edges.map((e) => ({ u: nodes[e.ui], v: nodes[e.vi], w: e.w })),
    source: nodes[sourceIndex],
  }));

describe('Property 4: Dijkstra minimiza la suma de Pesos (Task 3.3)', () => {
  it('cumple las invariantes de la Property 4 en dígrafos aleatorios (≥ 100 casos)', () => {
    fc.assert(
      fc.property(graphArb, ({ nodes, edges, source }) => {
        const graph = makeDigraph(nodes, edges);
        const result = dijkstra(graph, source);
        const dist = result.dist;

        // (7.2) El origen siempre tiene distancia 0.
        expect(dist.get(String(source))).toBe(0);

        // (7.2/7.5) Desigualdad de relajación: para toda arista u→v con u
        // alcanzable, dist(v) ≤ dist(u) + w. Un v no alcanzado sería ∞ y la
        // cota se violaría, así que todo v con u alcanzable debe estar en dist.
        for (const e of edges) {
          const du = dist.get(String(e.u));
          if (du === undefined) continue; // u inalcanzable ⇒ sin restricción
          const dv = dist.get(String(e.v));
          expect(dv).not.toBeUndefined();
          expect(dv!).toBeLessThanOrEqual(du + e.w);
        }

        // Referencia independiente (refuerza 7.5): Dijkstra y Bellman-Ford
        // deben coincidir en el conjunto de nodos alcanzables y en sus valores.
        const reference = bellmanFord(nodes, edges, source);
        expect(dist.size).toBe(reference.size);
        for (const [key, value] of reference) {
          expect(dist.get(key)).toBe(value);
        }

        for (const target of nodes) {
          const key = String(target);
          const d = dist.get(key);
          const path = pathTo(graph, result, target);

          if (d === undefined) {
            // (7.4) Inalcanzable: sin entrada en dist, pathTo null y
            // distToType hacia ese destino aislado da Infinity.
            expect(path).toBeNull();
            expect(distToType(graph, source, [target])).toBe(Infinity);
          } else {
            // (7.3) Alcanzable: pathTo da un camino bien formado cuyo peso
            // total es EXACTAMENTE dist(target).
            expect(path).not.toBeNull();
            const p = path!;
            expect(p[0]).toBe(source);
            expect(p[p.length - 1]).toBe(target);
            const weight = pathWeight(p, edges);
            expect(weight).not.toBeNull(); // usa solo aristas existentes
            expect(weight).toBe(d);
            // (7.2) distToType hacia un único destino alcanzable = su dist.
            expect(distToType(graph, source, [target])).toBe(d);
          }
        }

        // (7.4) El conjunto de TODOS los nodos inalcanzables también da ∞.
        const unreachable = nodes.filter((n) => dist.get(String(n)) === undefined);
        if (unreachable.length > 0) {
          expect(distToType(graph, source, unreachable)).toBe(Infinity);
        }
      }),
      { numRuns: 300 },
    );
  });
});
