// core/dijkstra.test.ts — Pruebas de ejemplo de Dijkstra (Task 3.2).
//
// Grafos pequeños y concretos, con pesos elegidos a mano, para comprobar:
//   - distancias calculadas a mano desde un `source` (result.dist exacto);
//   - `pathTo` reconstruye el camino esperado y su peso coincide con dist(target);
//   - nodo inalcanzable: `distToType` da ∞ y `pathTo` da `null` (Req 7.4);
//   - minimiza la SUMA de pesos, no la cantidad de aristas/saltos (Req 7.5);
//   - el Tipo más cercano en distancia difiere del más cercano en saltos (Req 7.6);
//   - desempate determinista por `key` menor ante caminos de igual peso (Req 7.5).
//
// No contiene la prueba de propiedad con fast-check (eso es la Task 3.3).
//
// _Requirements: 7.4, 7.5, 7.6_

import { describe, expect, it } from 'vitest';
import { dijkstra, distToType, pathTo, type Graph } from './dijkstra';

// Grafo no dirigido con N = number y adyacencia por Map.
// `key = String(n)`: identidad del nodo y, a la vez, desempate estable.
// Cada arista {u, v, w} se añade en ambos sentidos.
function makeGraph(
  nodes: readonly number[],
  edges: ReadonlyArray<{ u: number; v: number; w: number }>,
): Graph<number> {
  const adj = new Map<number, Array<{ to: number; w: number }>>();
  for (const n of nodes) adj.set(n, []);
  const ensure = (n: number): Array<{ to: number; w: number }> => {
    let list = adj.get(n);
    if (list === undefined) {
      list = [];
      adj.set(n, list);
    }
    return list;
  };
  for (const e of edges) {
    ensure(e.u).push({ to: e.v, w: e.w });
    ensure(e.v).push({ to: e.u, w: e.w });
  }
  return {
    neighbors: (node) => adj.get(node) ?? [],
    key: (node) => String(node),
  };
}

// Grafo DIRIGIDO con N = number. Útil para forzar un único sentido de las
// aristas y construir casos donde "menos saltos" no es "menor peso".
function makeDigraph(
  nodes: readonly number[],
  edges: ReadonlyArray<{ u: number; v: number; w: number }>,
): Graph<number> {
  const adj = new Map<number, Array<{ to: number; w: number }>>();
  for (const n of nodes) adj.set(n, []);
  const ensure = (n: number): Array<{ to: number; w: number }> => {
    let list = adj.get(n);
    if (list === undefined) {
      list = [];
      adj.set(n, list);
    }
    return list;
  };
  for (const e of edges) ensure(e.u).push({ to: e.v, w: e.w });
  return {
    neighbors: (node) => adj.get(node) ?? [],
    key: (node) => String(node),
  };
}

describe('dijkstra: distancias calculadas a mano', () => {
  // Grafo no dirigido:
  //   0-1 (4), 0-2 (1), 1-2 (2), 1-3 (1), 2-3 (5)
  //
  // Desde source = 0, a mano:
  //   dist(0) = 0
  //   dist(2) = 1                  (arista 0-2)
  //   dist(1) = min(4, 1+2) = 3    (0-2-1 mejora al directo 0-1)
  //   dist(3) = min(3+1, 1+5) = 4  (0-2-1-3 = 4 mejora a 0-2-3 = 6)
  const graph = makeGraph(
    [0, 1, 2, 3],
    [
      { u: 0, v: 1, w: 4 },
      { u: 0, v: 2, w: 1 },
      { u: 1, v: 2, w: 2 },
      { u: 1, v: 3, w: 1 },
      { u: 2, v: 3, w: 5 },
    ],
  );

  it('result.dist coincide exactamente con los valores calculados a mano', () => {
    const { dist } = dijkstra(graph, 0);
    expect(dist.get('0')).toBe(0);
    expect(dist.get('1')).toBe(3);
    expect(dist.get('2')).toBe(1);
    expect(dist.get('3')).toBe(4);
  });

  it('pathTo reconstruye el camino mínimo 0→2→1→3 y su peso es dist(3)', () => {
    const result = dijkstra(graph, 0);
    const path = pathTo(graph, result, 3);
    expect(path).toEqual([0, 2, 1, 3]);

    // El peso del camino reconstruido debe ser exactamente dist(target).
    const weight = pathWeight(graph, path!);
    expect(weight).toBe(result.dist.get('3'));
    expect(weight).toBe(4);
  });

  it('el origen tiene distancia 0 y camino unitario', () => {
    const result = dijkstra(graph, 0);
    expect(result.dist.get('0')).toBe(0);
    expect(pathTo(graph, result, 0)).toEqual([0]);
  });
});

describe('dijkstra: nodo inalcanzable → ∞ / null (Req 7.4)', () => {
  // Dos componentes conexas: {0, 1} y {2} (nodo aislado).
  const graph = makeGraph(
    [0, 1, 2],
    [{ u: 0, v: 1, w: 3 }],
  );

  it('dist no tiene entrada para el nodo inalcanzable', () => {
    const { dist } = dijkstra(graph, 0);
    expect(dist.get('1')).toBe(3);
    expect(dist.has('2')).toBe(false); // ausencia = distancia ∞
  });

  it('distToType hacia un destino inalcanzable devuelve Infinity', () => {
    expect(distToType(graph, 0, [2])).toBe(Infinity);
  });

  it('distToType con la lista de destinos vacía devuelve Infinity', () => {
    expect(distToType(graph, 0, [])).toBe(Infinity);
  });

  it('pathTo hacia un nodo inalcanzable devuelve null', () => {
    const result = dijkstra(graph, 0);
    expect(pathTo(graph, result, 2)).toBeNull();
  });
});

describe('dijkstra: minimiza la suma de pesos, no los saltos (Req 7.5)', () => {
  // Grafo no dirigido con dos rutas de 0 a 1:
  //   - directa 0-1: un solo salto, peso 10;
  //   - rodeo 0-2-3-1: tres saltos, peso 1+1+1 = 3.
  // El camino con MENOS aristas (1 salto) tiene MAYOR peso (10). Dijkstra debe
  // elegir el de menor peso aunque tenga más saltos.
  const graph = makeGraph(
    [0, 1, 2, 3],
    [
      { u: 0, v: 1, w: 10 },
      { u: 0, v: 2, w: 1 },
      { u: 2, v: 3, w: 1 },
      { u: 3, v: 1, w: 1 },
    ],
  );

  it('dist(1) es 3 (ruta de 3 saltos) y no 10 (ruta de 1 salto)', () => {
    const { dist } = dijkstra(graph, 0);
    expect(dist.get('1')).toBe(3);
  });

  it('pathTo elige el camino de mayor número de saltos pero menor peso', () => {
    const result = dijkstra(graph, 0);
    const path = pathTo(graph, result, 1);
    expect(path).toEqual([0, 2, 3, 1]); // 3 saltos, no el salto directo 0→1
    expect(pathWeight(graph, path!)).toBe(3);
  });
});

describe('dijkstra: Tipo más cercano en distancia ≠ más cercano en saltos (Req 7.6)', () => {
  // Modela un conjunto de Estaciones de un mismo Tipo (destinos) y mide
  // d(origen, Tipo) con distToType. Grafo DIRIGIDO desde el origen 0:
  //
  //   0 → 10 (peso 9)          destino "cercano en saltos": 1 salto, peso 9
  //   0 → 1 (peso 1)
  //   1 → 20 (peso 1)          destino "lejano en saltos":  2 saltos, peso 2
  //
  // Destinos del Tipo = {10, 20}.
  //   - Más cercano en SALTOS: 10 (1 salto), pero cuesta 9 en peso.
  //   - Más cercano en PESO:   20 (2 saltos), que cuesta solo 2.
  // distToType minimiza PESO, así que devuelve 2 (el destino a MÁS saltos).
  // Si minimizara saltos devolvería 9, que es justo lo que NO debe pasar.
  const graph = makeDigraph(
    [0, 1, 10, 20],
    [
      { u: 0, v: 10, w: 9 },
      { u: 0, v: 1, w: 1 },
      { u: 1, v: 20, w: 1 },
    ],
  );
  const typeTargets = [10, 20];

  it('distToType devuelve el peso del destino a MÁS saltos (2), no el de 1 salto (9)', () => {
    expect(distToType(graph, 0, typeTargets)).toBe(2);
  });

  it('las distancias individuales confirman por qué el resultado difiere entre saltos y peso', () => {
    const { dist } = dijkstra(graph, 0);
    // 10 está a 1 salto pero a peso 9; 20 está a 2 saltos pero a peso 2.
    expect(dist.get('10')).toBe(9);
    expect(dist.get('20')).toBe(2);
    // El mínimo en PESO (2) corresponde al destino con MÁS saltos (20).
    expect(Math.min(dist.get('10')!, dist.get('20')!)).toBe(dist.get('20'));
  });

  it('el camino al destino elegido por peso pasa por el intermediario', () => {
    const result = dijkstra(graph, 0);
    expect(pathTo(graph, result, 20)).toEqual([0, 1, 20]); // 2 saltos
    expect(pathTo(graph, result, 10)).toEqual([0, 10]); // 1 salto, peso mayor
  });
});

describe('dijkstra: desempate determinista por key menor (Req 7.5)', () => {
  // Dos caminos de 0 a 3 con el MISMO peso total (2):
  //   0-1-3: 1 + 1 = 2
  //   0-2-3: 1 + 1 = 2
  // Ante el empate, la cola extrae antes el nodo de `key` menor: "1" < "2", de
  // modo que 1 relaja 3 primero y, como la relajación usa < estricto, 2 no
  // sobreescribe el predecesor. El camino reconstruido es siempre 0→1→3.
  const graph = makeGraph(
    [0, 1, 2, 3],
    [
      { u: 0, v: 1, w: 1 },
      { u: 0, v: 2, w: 1 },
      { u: 1, v: 3, w: 1 },
      { u: 2, v: 3, w: 1 },
    ],
  );

  it('ambos caminos tienen el mismo peso mínimo (2)', () => {
    const { dist } = dijkstra(graph, 0);
    expect(dist.get('3')).toBe(2);
  });

  it('pathTo devuelve siempre el camino del predecesor de key menor (0→1→3)', () => {
    // Se repite varias veces para documentar que el resultado es estable.
    for (let i = 0; i < 5; i++) {
      const result = dijkstra(graph, 0);
      expect(pathTo(graph, result, 3)).toEqual([0, 1, 3]);
    }
  });
});

// Suma los pesos de las aristas recorridas por `path` en `graph`.
// Lanza si dos nodos consecutivos no están conectados (protege las aserciones).
function pathWeight(graph: Graph<number>, path: readonly number[]): number {
  let total = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const from = path[i];
    const to = path[i + 1];
    const edge = graph.neighbors(from).find((e) => e.to === to);
    if (edge === undefined) {
      throw new Error(`Arista inexistente en el camino: ${from} -> ${to}`);
    }
    total += edge.w;
  }
  return total;
}
