// core/map.ts — Modelo del mapa y validación (Req 5, 6).
//
// `loadMap` NO lanza excepciones: valida el JSON y devuelve un `LoadResult`
// discriminado. Los mensajes de error están en español.
//
// Orden de validación (determinista; ante varios errores se reporta el primero
// que aparece en este orden):
//   1. BAD_STRUCTURE   — forma de MapData (campos, tipos, dominios).      (Req 6.2, 5.1, 5.9)
//   2. DUPLICATE_ID    — ids de Estación repetidos.                        (Req 5.3)
//   3. MISSING_STATION — Avenida que referencia un id inexistente.         (Req 5.4)
//   4. WEIGHT_TOO_SMALL— Peso round(dist euclídea) < 1.                    (Req 5.2, 5.5)
//   5. STAGE1_COUNT    — la Etapa 1 no tiene exactamente 3 Estaciones.     (Req 5.8)
//   6. STAGE1_TYPES    — V₁ tiene menos de 2 Tipos distintos.             (Req 5.7)
//   7. DISCONNECTED_STAGE — algún G[V_k] no es conexo (k = 1..m).         (Req 5.6)

export type ShapeType = 'circle' | 'square' | 'triangle' | 'star' | 'diamond';

export interface StationData { id: number; x: number; y: number; type: ShapeType; stage: number; }
export interface EdgeData { u: number; v: number; }
export interface MapData { stations: StationData[]; edges: EdgeData[]; }

export interface Avenue { u: number; v: number; w: number; }  // w entero >= 1 (Cuadritos)

export interface GameMap {
  stations: ReadonlyMap<number, StationData>;
  avenues: readonly Avenue[];
  adjacency: ReadonlyMap<number, ReadonlyArray<{ to: number; w: number }>>;
  stageCount: number;                       // m
  visibleAt(k: number): StationData[];      // V_k = { stage <= k }
}

export type MapErrorCode =
  | 'DUPLICATE_ID' | 'MISSING_STATION' | 'WEIGHT_TOO_SMALL'
  | 'DISCONNECTED_STAGE' | 'STAGE1_TYPES' | 'STAGE1_COUNT' | 'BAD_STRUCTURE';
export interface MapError { code: MapErrorCode; message: string; }  // message en español

export type LoadResult = { ok: true; map: GameMap } | { ok: false; error: MapError };

const SHAPE_TYPES: readonly ShapeType[] = ['circle', 'square', 'triangle', 'star', 'diamond'];

function fail(code: MapErrorCode, message: string): { ok: false; error: MapError } {
  return { ok: false, error: { code, message } };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isShapeType(value: unknown): value is ShapeType {
  return typeof value === 'string' && (SHAPE_TYPES as readonly string[]).includes(value);
}

// Valida la forma de MapData devolviendo un MapData tipado o un error BAD_STRUCTURE.
// Acepta x, y numéricas no enteras (Req 5.9); exige stage entero >= 1.
function parseStructure(json: unknown): { ok: true; data: MapData } | { ok: false; error: MapError } {
  if (!isPlainObject(json)) {
    return fail('BAD_STRUCTURE', 'El mapa debe ser un objeto con los campos "stations" y "edges".');
  }
  if (!Array.isArray(json.stations)) {
    return fail('BAD_STRUCTURE', 'Falta el campo "stations" o no es un arreglo.');
  }
  if (!Array.isArray(json.edges)) {
    return fail('BAD_STRUCTURE', 'Falta el campo "edges" o no es un arreglo.');
  }

  const stations: StationData[] = [];
  for (let i = 0; i < json.stations.length; i++) {
    const s = json.stations[i];
    if (!isPlainObject(s)) {
      return fail('BAD_STRUCTURE', `La estación en el índice ${i} no es un objeto.`);
    }
    if (typeof s.id !== 'number' || !Number.isInteger(s.id)) {
      return fail('BAD_STRUCTURE', `La estación en el índice ${i} tiene un "id" inválido: debe ser un entero.`);
    }
    if (typeof s.x !== 'number' || !Number.isFinite(s.x)) {
      return fail('BAD_STRUCTURE', `La estación con id ${s.id} tiene una coordenada "x" inválida: debe ser un número.`);
    }
    if (typeof s.y !== 'number' || !Number.isFinite(s.y)) {
      return fail('BAD_STRUCTURE', `La estación con id ${s.id} tiene una coordenada "y" inválida: debe ser un número.`);
    }
    if (!isShapeType(s.type)) {
      return fail('BAD_STRUCTURE', `La estación con id ${s.id} tiene un "type" inválido: debe ser uno de ${SHAPE_TYPES.join(', ')}.`);
    }
    if (typeof s.stage !== 'number' || !Number.isInteger(s.stage) || s.stage < 1) {
      return fail('BAD_STRUCTURE', `La estación con id ${s.id} tiene un "stage" inválido: debe ser un entero mayor o igual que 1.`);
    }
    stations.push({ id: s.id, x: s.x, y: s.y, type: s.type, stage: s.stage });
  }

  const edges: EdgeData[] = [];
  for (let i = 0; i < json.edges.length; i++) {
    const e = json.edges[i];
    if (!isPlainObject(e)) {
      return fail('BAD_STRUCTURE', `La arista en el índice ${i} no es un objeto.`);
    }
    if (typeof e.u !== 'number' || !Number.isInteger(e.u)) {
      return fail('BAD_STRUCTURE', `La arista en el índice ${i} tiene un "u" inválido: debe ser un entero.`);
    }
    if (typeof e.v !== 'number' || !Number.isInteger(e.v)) {
      return fail('BAD_STRUCTURE', `La arista en el índice ${i} tiene un "v" inválido: debe ser un entero.`);
    }
    edges.push({ u: e.u, v: e.v });
  }

  return { ok: true, data: { stations, edges } };
}

// Comprueba si el subgrafo inducido G[V_k] es conexo usando solo aristas con
// ambos extremos en V_k. Un subgrafo vacío se considera conexo.
function isStageConnected(
  verticesInStage: number[],
  adjacency: Map<number, Array<{ to: number; w: number }>>,
  inStage: Set<number>,
): boolean {
  if (verticesInStage.length <= 1) return true;
  const visited = new Set<number>();
  const start = verticesInStage[0];
  const queue: number[] = [start];
  visited.add(start);
  while (queue.length > 0) {
    const current = queue.pop() as number;
    const neighbors = adjacency.get(current) ?? [];
    for (const { to } of neighbors) {
      if (inStage.has(to) && !visited.has(to)) {
        visited.add(to);
        queue.push(to);
      }
    }
  }
  return visited.size === verticesInStage.length;
}

export function loadMap(json: unknown): LoadResult {
  // 1. Estructura (Req 6.2, 5.1, 5.9).
  const parsed = parseStructure(json);
  if (!parsed.ok) return parsed;
  const { stations, edges } = parsed.data;

  // 2. Ids únicos (Req 5.3).
  const byId = new Map<number, StationData>();
  for (const s of stations) {
    if (byId.has(s.id)) {
      return fail('DUPLICATE_ID', `El id ${s.id} está repetido en más de una estación.`);
    }
    byId.set(s.id, s);
  }

  // 3. Aristas con extremos existentes (Req 5.4).
  for (const e of edges) {
    const missing = !byId.has(e.u) ? e.u : !byId.has(e.v) ? e.v : null;
    if (missing !== null) {
      return fail('MISSING_STATION', `La avenida (${e.u}, ${e.v}) referencia el id ${missing}, que no corresponde a ninguna estación.`);
    }
  }

  // 4. Pesos: round(dist euclídea) entero >= 1 (Req 5.2, 5.5).
  const avenues: Avenue[] = [];
  for (const e of edges) {
    const a = byId.get(e.u) as StationData;
    const b = byId.get(e.v) as StationData;
    const w = Math.round(Math.hypot(a.x - b.x, a.y - b.y));
    if (w < 1) {
      return fail('WEIGHT_TOO_SMALL', `La avenida (${e.u}, ${e.v}) tiene un peso calculado de ${w}, menor que 1.`);
    }
    avenues.push({ u: e.u, v: e.v, w });
  }

  // 5. Etapa 1: exactamente 3 Estaciones (Req 5.8).
  const stage1 = stations.filter((s) => s.stage === 1);
  if (stage1.length !== 3) {
    return fail('STAGE1_COUNT', `La Etapa 1 debe contener exactamente 3 estaciones; se encontraron ${stage1.length}.`);
  }

  // 6. V₁ con al menos 2 Tipos distintos (Req 5.7).
  const stage1Types = new Set(stage1.map((s) => s.type));
  if (stage1Types.size < 2) {
    return fail('STAGE1_TYPES', 'La Etapa 1 debe contener al menos 2 tipos distintos de estación.');
  }

  // Adyacencia no dirigida (cada avenida en ambos sentidos).
  const adjacency = new Map<number, Array<{ to: number; w: number }>>();
  for (const s of stations) adjacency.set(s.id, []);
  for (const a of avenues) {
    (adjacency.get(a.u) as Array<{ to: number; w: number }>).push({ to: a.v, w: a.w });
    (adjacency.get(a.v) as Array<{ to: number; w: number }>).push({ to: a.u, w: a.w });
  }

  // 7. Conexidad de cada G[V_k], k = 1..m (Req 5.6).
  const stageCount = stations.reduce((m, s) => Math.max(m, s.stage), 1);
  for (let k = 1; k <= stageCount; k++) {
    const verticesInStage = stations.filter((s) => s.stage <= k).map((s) => s.id);
    const inStage = new Set(verticesInStage);
    if (!isStageConnected(verticesInStage, adjacency, inStage)) {
      return fail('DISCONNECTED_STAGE', `El subgrafo de la Etapa ${k} no es conexo.`);
    }
  }

  const readonlyAdjacency: ReadonlyMap<number, ReadonlyArray<{ to: number; w: number }>> = adjacency;
  const map: GameMap = {
    stations: byId,
    avenues,
    adjacency: readonlyAdjacency,
    stageCount,
    visibleAt(k: number): StationData[] {
      return stations.filter((s) => s.stage <= k);
    },
  };

  return { ok: true, map };
}

// Serializa un MapData a JSON indentado sin los Pesos (solo stations y edges).
// Orden estable de stations y edges para garantizar la ida y vuelta (Req 6.1, 6.3).
export function serializeMap(data: MapData): string {
  const stations = data.stations.map((s) => ({
    id: s.id,
    x: s.x,
    y: s.y,
    type: s.type,
    stage: s.stage,
  }));
  const edges = data.edges.map((e) => ({ u: e.u, v: e.v }));
  return JSON.stringify({ stations, edges }, null, 2);
}
