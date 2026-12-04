// core/map.ts — Modelo del mapa y validación (grafo COMPLETO, sin avenidas).
//
// CAMBIO DE MODELO (opción A, estilo Mini Metro): el grafo ya no tiene un
// conjunto fijo de aristas (avenidas). Ahora es COMPLETO: existe una arista
// entre cada par de Estaciones, con peso = round(distancia euclídea) >= 1. Las
// líneas del jugador pueden ir libremente de cualquier Estación a cualquier
// otra. El campo `edges` del JSON se ignora (retrocompatibilidad); ya no se
// valida ni se usa.
//
// `loadMap` NO lanza: valida el JSON y devuelve un `LoadResult` discriminado.
// Mensajes en español.
//
// Orden de validación (determinista; se reporta el primer error en este orden):
//   1. BAD_STRUCTURE — forma de MapData (campos, tipos, dominios).
//   2. DUPLICATE_ID  — ids de Estación repetidos.
//   3. STAGE1_COUNT  — la Etapa 1 no tiene exactamente 3 Estaciones.
//   4. STAGE1_TYPES  — V₁ tiene menos de 2 Tipos distintos.
//   5. COINCIDENT_STATIONS — dos Estaciones tan juntas que su distancia
//      redondeada sería 0 (una arista de peso 0 rompería el modelo).
//
// Ya no existen MISSING_STATION, WEIGHT_TOO_SMALL por avenida ni
// DISCONNECTED_STAGE: con grafo completo, todo G[V_k] con >=1 vértice es conexo.

export type ShapeType = 'circle' | 'square' | 'triangle' | 'star' | 'diamond';

export interface StationData { id: number; x: number; y: number; type: ShapeType; stage: number; }
/** Arista explícita del JSON. Se acepta por retrocompatibilidad pero se ignora. */
export interface EdgeData { u: number; v: number; }
export interface MapData { stations: StationData[]; edges?: EdgeData[]; }

/** Arista del grafo completo entre dos Estaciones (peso entero >= 1). */
export interface Edge { u: number; v: number; w: number; }

export interface GameMap {
  stations: ReadonlyMap<number, StationData>;
  /** Peso entero >= 1 entre cualquier par de Estaciones (grafo completo). */
  weight(a: number, b: number): number;
  /**
   * Vecinos de una Estación en el grafo COMPLETO: todas las demás Estaciones,
   * cada una con el peso = round(distancia euclídea). O(n) por llamada.
   */
  adjacency: ReadonlyMap<number, ReadonlyArray<{ to: number; w: number }>>;
  stageCount: number;                       // m
  visibleAt(k: number): StationData[];      // V_k = { stage <= k }
}

export type MapErrorCode =
  | 'DUPLICATE_ID' | 'STAGE1_TYPES' | 'STAGE1_COUNT'
  | 'COINCIDENT_STATIONS' | 'BAD_STRUCTURE';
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

/** Peso entre dos Estaciones: round(distancia euclídea), mínimo 1. */
function edgeWeight(a: StationData, b: StationData): number {
  return Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y)));
}

// Valida la forma de MapData. Acepta x, y no enteras; exige stage entero >= 1.
// El campo `edges` es opcional y, si viene, solo se valida que sea un arreglo.
function parseStructure(json: unknown): { ok: true; data: MapData } | { ok: false; error: MapError } {
  if (!isPlainObject(json)) {
    return fail('BAD_STRUCTURE', 'El mapa debe ser un objeto con el campo "stations".');
  }
  if (!Array.isArray(json.stations)) {
    return fail('BAD_STRUCTURE', 'Falta el campo "stations" o no es un arreglo.');
  }
  if (json.edges !== undefined && !Array.isArray(json.edges)) {
    return fail('BAD_STRUCTURE', 'El campo "edges" debe ser un arreglo si está presente.');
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

  return { ok: true, data: { stations } };
}

export function loadMap(json: unknown): LoadResult {
  // 1. Estructura.
  const parsed = parseStructure(json);
  if (!parsed.ok) return parsed;
  const { stations } = parsed.data;

  // 2. Ids únicos.
  const byId = new Map<number, StationData>();
  for (const s of stations) {
    if (byId.has(s.id)) {
      return fail('DUPLICATE_ID', `El id ${s.id} está repetido en más de una estación.`);
    }
    byId.set(s.id, s);
  }

  // 3. Etapa 1: exactamente 3 Estaciones.
  const stage1 = stations.filter((s) => s.stage === 1);
  if (stage1.length !== 3) {
    return fail('STAGE1_COUNT', `La Etapa 1 debe contener exactamente 3 estaciones; se encontraron ${stage1.length}.`);
  }

  // 4. V₁ con al menos 2 Tipos distintos.
  const stage1Types = new Set(stage1.map((s) => s.type));
  if (stage1Types.size < 2) {
    return fail('STAGE1_TYPES', 'La Etapa 1 debe contener al menos 2 tipos distintos de estación.');
  }

  // 5. No puede haber dos Estaciones coincidentes (peso 0 rompería el modelo).
  for (let i = 0; i < stations.length; i++) {
    for (let j = i + 1; j < stations.length; j++) {
      const a = stations[i];
      const b = stations[j];
      if (Math.round(Math.hypot(a.x - b.x, a.y - b.y)) < 1) {
        return fail(
          'COINCIDENT_STATIONS',
          `Las estaciones ${a.id} y ${b.id} están demasiado juntas: deben separarse para que su distancia sea al menos 1.`,
        );
      }
    }
  }

  // Adyacencia del grafo COMPLETO: cada Estación con todas las demás.
  const adjacency = new Map<number, Array<{ to: number; w: number }>>();
  for (const s of stations) {
    const neighbors: Array<{ to: number; w: number }> = [];
    for (const t of stations) {
      if (t.id === s.id) continue;
      neighbors.push({ to: t.id, w: edgeWeight(s, t) });
    }
    adjacency.set(s.id, neighbors);
  }

  const stageCount = stations.reduce((m, s) => Math.max(m, s.stage), 1);
  const readonlyAdjacency: ReadonlyMap<number, ReadonlyArray<{ to: number; w: number }>> = adjacency;

  const map: GameMap = {
    stations: byId,
    weight(a: number, b: number): number {
      const sa = byId.get(a);
      const sb = byId.get(b);
      if (sa === undefined || sb === undefined) return Infinity;
      return edgeWeight(sa, sb);
    },
    adjacency: readonlyAdjacency,
    stageCount,
    visibleAt(k: number): StationData[] {
      return stations.filter((s) => s.stage <= k);
    },
  };

  return { ok: true, map };
}

// Serializa un MapData a JSON indentado (solo stations; sin edges ni pesos).
// La ida y vuelta loadMap(JSON.parse(serializeMap(d))) reproduce el mapa.
export function serializeMap(data: MapData): string {
  const stations = data.stations.map((s) => ({
    id: s.id,
    x: s.x,
    y: s.y,
    type: s.type,
    stage: s.stage,
  }));
  return JSON.stringify({ stations }, null, 2);
}