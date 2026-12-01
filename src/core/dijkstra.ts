// core/dijkstra.ts — Algoritmo de Dijkstra genérico (Req 7).
//
// Un único Dijkstra sirve tanto para el óptimo S* sobre G[V_k] como para la
// red del jugador H (ver `expanded.ts`). El algoritmo es genérico sobre el
// tipo de nodo `N`: el grafo se describe mediante `Graph<N>`, que expone la
// vecindad de un nodo y una `key(node)` estable (string) que da la identidad
// del nodo y, a la vez, el desempate determinista.
//
// Representación de lo INALCANZABLE (coherente en todo el módulo):
//   - En `DijkstraResult.dist` y `.prev` SOLO aparecen las claves de los nodos
//     alcanzados desde `source`. Un nodo inalcanzable NO tiene entrada: su
//     `dist.get(key)` es `undefined`, que se interpreta como distancia ∞.
//   - `distToType` traduce esa ausencia a `Infinity` en su valor de retorno.
//   - `pathTo` traduce esa ausencia a `null` (no existe camino). (Req 7.4)
//
// Minimiza la SUMA de Pesos de las aristas, no la cantidad de saltos (Req 7.5).
// Los Pesos deben ser enteros no negativos (Req 7.1).

export interface Graph<N> {
  neighbors(node: N): ReadonlyArray<{ to: N; w: number }>; // w entero >= 0
  key(node: N): string; // identidad + desempate estable
}

export interface DijkstraResult<N> {
  dist: Map<string, number>; // key -> distancia mínima (solo nodos alcanzados)
  prev: Map<string, N | null>; // key -> nodo previo en un camino mínimo (null en el origen)
}

// Entrada de la cola de prioridad: distancia acumulada, clave de desempate y nodo.
interface HeapEntry<N> {
  dist: number;
  key: string;
  node: N;
}

// Cola de prioridad (min-heap binario) interna al módulo, sin dependencias.
// Ordena primero por `dist` ascendente y, ante empate, por `key` lexicográfico
// ascendente. Así el nodo que se extrae ante igual distancia es el de `key`
// menor, fijando un orden de proceso determinista (Req 7.5, desempate estable).
class MinHeap<N> {
  private readonly items: HeapEntry<N>[] = [];

  // `a` tiene mayor prioridad que `b` (debe salir antes de la cola).
  private higherPriority(a: HeapEntry<N>, b: HeapEntry<N>): boolean {
    if (a.dist !== b.dist) return a.dist < b.dist;
    return a.key < b.key;
  }

  push(entry: HeapEntry<N>): void {
    const items = this.items;
    items.push(entry);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.higherPriority(items[i], items[parent])) {
        [items[i], items[parent]] = [items[parent], items[i]];
        i = parent;
      } else {
        break;
      }
    }
  }

  pop(): HeapEntry<N> | undefined {
    const items = this.items;
    const n = items.length;
    if (n === 0) return undefined;
    const top = items[0];
    const last = items.pop() as HeapEntry<N>;
    if (n > 1) {
      items[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  private siftDown(start: number): void {
    const items = this.items;
    const n = items.length;
    let i = start;
    for (;;) {
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      let best = i;
      if (left < n && this.higherPriority(items[left], items[best])) best = left;
      if (right < n && this.higherPriority(items[right], items[best])) best = right;
      if (best === i) break;
      [items[i], items[best]] = [items[best], items[i]];
      i = best;
    }
  }
}

// Dijkstra desde `source`. Devuelve `dist`/`prev` solo para nodos alcanzados.
//
// Se usa una cola de prioridad con entradas posiblemente obsoletas (lazy
// deletion): al extraer una entrada cuya distancia ya no es la mejor conocida
// se descarta. El desempate por `key` menor hace que, ante distancias iguales,
// el `prev` registrado sea siempre el proveniente del vértice de `key` menor,
// de modo que los caminos reconstruidos son deterministas (Req 7.5).
export function dijkstra<N>(graph: Graph<N>, source: N): DijkstraResult<N> {
  const dist = new Map<string, number>();
  const prev = new Map<string, N | null>();
  const heap = new MinHeap<N>();

  const sourceKey = graph.key(source);
  dist.set(sourceKey, 0);
  prev.set(sourceKey, null);
  heap.push({ dist: 0, key: sourceKey, node: source });

  for (let entry = heap.pop(); entry !== undefined; entry = heap.pop()) {
    const current = entry;
    const best = dist.get(current.key);
    // Entrada obsoleta: ya encontramos un camino más corto a este nodo.
    if (best === undefined || current.dist > best) continue;

    for (const edge of graph.neighbors(current.node)) {
      const toKey = graph.key(edge.to);
      const candidate = current.dist + edge.w;
      const known = dist.get(toKey);
      // Relaja con < estricto: ante empate se conserva el camino ya hallado,
      // que proviene de un vértice de `key` <= al actual por el orden de la cola.
      if (known === undefined || candidate < known) {
        dist.set(toKey, candidate);
        prev.set(toKey, current.node);
        heap.push({ dist: candidate, key: toKey, node: edge.to });
      }
    }
  }

  return { dist, prev };
}

// Distancia mínima desde `source` hasta cualquier nodo de `targets` (Req 7.2).
// Devuelve `Infinity` si ningún target es alcanzable, si `targets` está vacío
// o si `source` no alcanza ninguno. Si `source` está en `targets`, es 0.
export function distToType<N>(graph: Graph<N>, source: N, targets: readonly N[]): number {
  if (targets.length === 0) return Infinity;
  const { dist } = dijkstra(graph, source);
  let best = Infinity;
  for (const target of targets) {
    const d = dist.get(graph.key(target));
    if (d !== undefined && d < best) best = d;
  }
  return best;
}

// Reconstruye un camino de Peso mínimo `source..target` a partir de `prev`
// (Req 7.3). Devuelve `null` si `target` es inalcanzable (Req 7.4). El Peso
// total del camino devuelto es exactamente `dist(target)`.
//
// `prev` está indexado por la `key` de cada nodo. Para recorrer la cadena de
// predecesores se necesita la `key` de cada nodo del camino, por eso se recibe
// el mismo `graph` usado en `dijkstra`.
export function pathTo<N>(graph: Graph<N>, result: DijkstraResult<N>, target: N): N[] | null {
  const targetKey = graph.key(target);
  if (!result.dist.has(targetKey)) return null;

  const path: N[] = [target];
  let parent = result.prev.get(targetKey);

  // Recorre predecesores hasta el origen, cuyo `prev` registrado es `null`.
  while (parent !== undefined && parent !== null) {
    path.push(parent);
    parent = result.prev.get(graph.key(parent));
  }

  // `parent === null` ⇒ se alcanzó el origen; cadena válida.
  // `parent === undefined` ⇒ predecesor sin entrada (estado inconsistente).
  if (parent === undefined) return null;

  return path.reverse();
}
