// core/expanded.ts — Grafo expandido H de la red del jugador (Req 9).
//
// H modela la red tal como la trazó el jugador. Cada Línea L_j genera un nodo
// expandido (v, j) por cada Estación v que recorre; viajar dentro de una Línea
// cuesta el Peso de la Avenida recorrida y transbordar entre dos Líneas que
// comparten la misma Estación cuesta 0. Sobre H se corre el Dijkstra genérico
// (`core/dijkstra.ts`) para obtener la distancia real del pasajero d_H.
//
// DECISIONES DE ROBUSTEZ (documentadas):
//
//   - Parejas consecutivas sin Avenida: el Peso de la arista de viaje (u,j)-(v,j)
//     se toma de `map.adjacency` (los Pesos ya validados por `loadMap`). Lo normal
//     es que las Líneas solo usen Avenidas existentes (Req 15). Si una pareja
//     consecutiva NO corresponde a ninguna Avenida del mapa, se OMITE esa arista
//     de viaje (se trata como inexistente). NUNCA se inventa un Peso. El resto de
//     la Línea sigue conectado por las parejas que sí son Avenidas.
//
//   - Super-source en `playerDistToType`: se introduce un nodo virtual conectado
//     con Peso 0 a todos los nodos origen (source, j). Así un único Dijkstra desde
//     el super-source da el mínimo sobre todas las Líneas que pasan por `source`,
//     equivalente a correr desde cada (source, j) y tomar el mínimo (Req 9.5).

import type { Graph } from './dijkstra';
import { dijkstra, pathTo } from './dijkstra';
import type { GameMap, ShapeType } from './map';

export interface Line {
  id: number; // j
  color: string;
  stations: number[]; // ids en orden a lo largo del camino/ciclo
  closed: boolean; // ciclo
}

export interface ExpandedNode {
  station: number; // v
  line: number; // j
}

// Clave estable de un nodo expandido: identidad y, a la vez, desempate
// determinista para el Dijkstra (Req 7.5). Formato `${station}:${line}`.
function nodeKey(node: ExpandedNode): string {
  return `${node.station}:${node.line}`;
}

// Devuelve el Peso de la Avenida u-v según el mapa, o `undefined` si u-v no es
// una Avenida existente. La adyacencia es no dirigida, basta consultar desde u.
function avenueWeight(map: GameMap, u: number, v: number): number | undefined {
  const neighbors = map.adjacency.get(u);
  if (neighbors === undefined) return undefined;
  for (const edge of neighbors) {
    if (edge.to === v) return edge.w;
  }
  return undefined;
}

// Construye H como un `Graph<ExpandedNode>` (Req 9.1-9.4).
//
// Precomputa un índice de adyacencia del grafo expandido (clave -> aristas) y
// un mapa clave -> nodo, de modo que `neighbors` solo hace una búsqueda O(1)
// sobre el índice ya calculado (no recalcula aristas en cada llamada).
export function buildExpanded(lines: readonly Line[], map: GameMap): Graph<ExpandedNode> {
  const adjacency = new Map<string, Array<{ to: ExpandedNode; w: number }>>();
  const nodes = new Map<string, ExpandedNode>();

  const ensureNode = (station: number, line: number): string => {
    const node: ExpandedNode = { station, line };
    const key = nodeKey(node);
    if (!nodes.has(key)) {
      nodes.set(key, node);
      adjacency.set(key, []);
    }
    return key;
  };

  // Añade una arista no dirigida (ambos sentidos) entre dos nodos ya creados.
  const addUndirected = (aKey: string, bKey: string, w: number): void => {
    const a = nodes.get(aKey) as ExpandedNode;
    const b = nodes.get(bKey) as ExpandedNode;
    (adjacency.get(aKey) as Array<{ to: ExpandedNode; w: number }>).push({ to: b, w });
    (adjacency.get(bKey) as Array<{ to: ExpandedNode; w: number }>).push({ to: a, w });
  };

  // 1. Nodos (v, j) y aristas de VIAJE por pares consecutivos (Req 9.1, 9.2, 9.4).
  for (const line of lines) {
    const seq = line.stations;
    // Garantiza que exista un nodo por cada Estación de la Línea, incluso si la
    // Línea tiene una sola Estación (sin aristas de viaje).
    for (const station of seq) ensureNode(station, line.id);

    // Pares consecutivos a lo largo del camino.
    for (let i = 0; i + 1 < seq.length; i++) {
      const u = seq[i];
      const v = seq[i + 1];
      const w = avenueWeight(map, u, v);
      if (w === undefined) continue; // pareja sin Avenida: se omite (robustez).
      addUndirected(nodeKey({ station: u, line: line.id }), nodeKey({ station: v, line: line.id }), w);
    }

    // Arista de cierre del ciclo: última con primera (Req 9.4).
    if (line.closed && seq.length >= 2) {
      const last = seq[seq.length - 1];
      const first = seq[0];
      const w = avenueWeight(map, last, first);
      if (w !== undefined) {
        addUndirected(
          nodeKey({ station: last, line: line.id }),
          nodeKey({ station: first, line: line.id }),
          w,
        );
      }
    }
  }

  // 2. Aristas de TRANSBORDO de Peso 0 (Req 9.3). Por cada Estación presente en
  //    dos o más Líneas, conecta todos los pares de nodos (v, j)-(v, l), j != l.
  const linesByStation = new Map<number, number[]>();
  for (const line of lines) {
    for (const station of line.stations) {
      let list = linesByStation.get(station);
      if (list === undefined) {
        list = [];
        linesByStation.set(station, list);
      }
      if (!list.includes(line.id)) list.push(line.id);
    }
  }
  for (const [station, lineIds] of linesByStation) {
    for (let i = 0; i < lineIds.length; i++) {
      for (let k = i + 1; k < lineIds.length; k++) {
        addUndirected(
          nodeKey({ station, line: lineIds[i] }),
          nodeKey({ station, line: lineIds[k] }),
          0,
        );
      }
    }
  }

  return {
    neighbors(node: ExpandedNode): ReadonlyArray<{ to: ExpandedNode; w: number }> {
      return adjacency.get(nodeKey(node)) ?? [];
    },
    key(node: ExpandedNode): string {
      return nodeKey(node);
    },
  };
}

// Nodo virtual usado como super-source en `playerDistToType`. Su `station` y
// `line` son -1 (ids imposibles para Estaciones/Líneas reales), de modo que su
// clave `-1:-1` no colisiona con ningún nodo expandido real.
const SUPER_SOURCE: ExpandedNode = { station: -1, line: -1 };

// d_H(source, type): mínima distancia en H desde CUALQUIER nodo (source, j)
// hasta CUALQUIER nodo (v, l) con τ(v) === type (Req 9.5).
//
//   - Si `source` no pertenece a ninguna Línea => Infinity (Req 9.6).
//   - Una Estación del tipo buscado que exista en el mapa pero no esté en
//     ninguna Línea NO es alcanzable en H: eso es correcto (d_H = ∞).
//
// Implementación: super-source virtual con aristas de Peso 0 hacia cada
// (source, j); un solo Dijkstra da el mínimo sobre todas las Líneas de origen.
export function playerDistToType(
  lines: readonly Line[],
  map: GameMap,
  source: number,
  type: ShapeType,
): number {
  // Líneas que pasan por `source`.
  const sourceLines: number[] = [];
  for (const line of lines) {
    if (line.stations.includes(source)) sourceLines.push(line.id);
  }
  if (sourceLines.length === 0) return Infinity; // Req 9.6.

  const base = buildExpanded(lines, map);

  // Aristas del super-source: Peso 0 hacia cada (source, j).
  const superEdges: Array<{ to: ExpandedNode; w: number }> = sourceLines.map((lineId) => ({
    to: { station: source, line: lineId },
    w: 0,
  }));

  // Grafo que extiende `base` añadiendo únicamente el super-source.
  const graph: Graph<ExpandedNode> = {
    neighbors(node: ExpandedNode): ReadonlyArray<{ to: ExpandedNode; w: number }> {
      if (node.station === SUPER_SOURCE.station && node.line === SUPER_SOURCE.line) {
        return superEdges;
      }
      return base.neighbors(node);
    },
    key(node: ExpandedNode): string {
      return nodeKey(node);
    },
  };

  const { dist } = dijkstra(graph, SUPER_SOURCE);

  // Nodos objetivo: (v, l) con τ(v) === type, presentes en alguna Línea.
  // Se recorre el conjunto de pares (Estación, Línea) existentes en H.
  let best = Infinity;
  for (const line of lines) {
    for (const station of line.stations) {
      const data = map.stations.get(station);
      if (data === undefined || data.type !== type) continue;
      const d = dist.get(nodeKey({ station, line: line.id }));
      if (d !== undefined && d < best) best = d;
    }
  }
  return best;
}

// --- Ruta del jugador en H (Task 5.3, Req 5.5 / 5.7) ------------------------
//
// ADICIÓN ESTRICTAMENTE ADITIVA: no modifica `buildExpanded` ni
// `playerDistToType`. Función de SOLO LECTURA que devuelve la secuencia de ids
// de ESTACIÓN del camino mínimo en H desde `source` hasta la Estación de Tipo
// `type` más cercana en la red del jugador, o `null` si es inalcanzable.
//
// Reutiliza el MISMO enfoque que `playerDistToType`: super-source virtual con
// aristas de Peso 0 hacia cada (source, j), un único `dijkstra` sobre H y
// `pathTo` para reconstruir el camino de nodos expandidos.
//
// PROYECCIÓN A ESTACIONES Y COLAPSO DE TRANSBORDOS. El camino en H es una
// secuencia de ExpandedNode (v, j). Dos nodos consecutivos pueden ser:
//   - una arista de VIAJE (u, j)-(v, j): u != v, misma Línea, Peso w(map,u,v);
//   - una arista de TRANSBORDO (v, j)-(v, l): MISMA Estación v, Peso 0.
// Al proyectar a ids de Estación colapsamos los transbordos: si el id de
// Estación del nodo actual coincide con el último ya emitido, NO se duplica.
// El resultado es la lista de Estaciones visitadas SIN repeticiones
// consecutivas. Como los tramos de viaje aportan su Peso w y los transbordos
// aportan 0 (y se colapsan), la suma de w(map, a, b) sobre pares consecutivos
// del camino PROYECTADO es exactamente d_H.
//
// El super-source se omite de la proyección: se recorre el camino de nodos
// reales que devuelve `pathTo` (que empieza en el nodo (source, j) elegido por
// el Dijkstra y termina en el objetivo), nunca el nodo virtual.
export function playerPathToType(
  lines: readonly Line[],
  map: GameMap,
  source: number,
  type: ShapeType,
): number[] | null {
  // Líneas que pasan por `source` (idéntico criterio que playerDistToType).
  const sourceLines: number[] = [];
  for (const line of lines) {
    if (line.stations.includes(source)) sourceLines.push(line.id);
  }
  if (sourceLines.length === 0) return null; // source fuera de toda Línea (Req 9.6).

  const base = buildExpanded(lines, map);

  // Aristas del super-source: Peso 0 hacia cada (source, j).
  const superEdges: Array<{ to: ExpandedNode; w: number }> = sourceLines.map((lineId) => ({
    to: { station: source, line: lineId },
    w: 0,
  }));

  // Grafo que extiende `base` añadiendo únicamente el super-source.
  const graph: Graph<ExpandedNode> = {
    neighbors(node: ExpandedNode): ReadonlyArray<{ to: ExpandedNode; w: number }> {
      if (node.station === SUPER_SOURCE.station && node.line === SUPER_SOURCE.line) {
        return superEdges;
      }
      return base.neighbors(node);
    },
    key(node: ExpandedNode): string {
      return nodeKey(node);
    },
  };

  const result = dijkstra(graph, SUPER_SOURCE);
  const { dist } = result;

  // Elige el nodo objetivo (v, l) con τ(v) === type de MENOR distancia. Ante
  // empate de distancia, desempata por la `key` del nodo (orden estable, como
  // el Dijkstra), para que la ruta devuelta sea determinista.
  let bestNode: ExpandedNode | null = null;
  let bestDist = Infinity;
  let bestKey = '';
  for (const line of lines) {
    for (const station of line.stations) {
      const data = map.stations.get(station);
      if (data === undefined || data.type !== type) continue;
      const node: ExpandedNode = { station, line: line.id };
      const key = nodeKey(node);
      const d = dist.get(key);
      if (d === undefined) continue;
      if (d < bestDist || (d === bestDist && key < bestKey)) {
        bestDist = d;
        bestNode = node;
        bestKey = key;
      }
    }
  }
  if (bestNode === null) return null; // d_H = ∞: ninguna Estación de ese Tipo alcanzable.

  // Camino de nodos expandidos desde el super-source hasta el objetivo.
  const nodePath = pathTo(graph, result, bestNode);
  if (nodePath === null) return null; // defensivo: dist finita ⇒ pathTo no falla.

  // Proyecta a ids de Estación colapsando transbordos (sin repetir el id de
  // Estación en pares consecutivos) y descartando el super-source virtual.
  const stations: number[] = [];
  for (const node of nodePath) {
    if (node.station === SUPER_SOURCE.station && node.line === SUPER_SOURCE.line) continue;
    if (stations.length === 0 || stations[stations.length - 1] !== node.station) {
      stations.push(node.station);
    }
  }
  return stations;
}
