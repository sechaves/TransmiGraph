// core/testing/arbitraries.ts — Generadores de fast-check reutilizables (Task 2.4).
//
// Este es un archivo FUENTE (no `.test`) para poder importarlo desde las
// pruebas de propiedad de `map.ts` y de los módulos posteriores (Dijkstra, H,
// evaluación, simulación), que también necesitan MapData válidos.
//
// `arbitraryValidMap` construye, POR CONSTRUCCIÓN, mapas que SIEMPRE pasan
// `loadMap` (`ok: true`). Garantías del generador:
//   - ids únicos (0..n-1);
//   - exactamente 3 Estaciones en la Etapa 1 con ≥ 2 Tipos distintos;
//   - stages 1..m sin saltos (toda Etapa intermedia está poblada);
//   - coordenadas en una rejilla de paso ≥ 3 y posiciones distintas, de modo
//     que todo Peso `round(dist euclídea)` sea entero ≥ 1 (la distancia mínima
//     entre dos puntos distintos de la rejilla es el paso, ≥ 3);
//   - cada subgrafo G[V_k] es conexo: las 3 Estaciones de la Etapa 1 se
//     conectan en triángulo y cada Estación nueva se conecta con al menos una
//     Estación ya visible (de una Etapa <= la suya).

import fc from 'fast-check';
import type { EdgeData, MapData, ShapeType, StationData } from '../map';

const SHAPE_TYPES: readonly ShapeType[] = ['circle', 'square', 'triangle', 'star', 'diamond'];

// Paso de la rejilla. Separa las Estaciones lo suficiente para que el Peso
// redondeado de cualquier Avenida sea >= 1 (distancia mínima = GRID_STEP).
const GRID_STEP = 3;

export interface ValidMapOptions {
  /** Número mínimo de Estaciones totales (>= 3). Por defecto 3. */
  minStations?: number;
  /** Número máximo de Estaciones totales (>= minStations). Por defecto 12. */
  maxStations?: number;
  /** Número mínimo de Etapas (>= 1). Por defecto 1. */
  minStages?: number;
  /** Número máximo de Etapas (>= minStages). Por defecto 4. */
  maxStages?: number;
  /**
   * Si es true, las coordenadas son reales (no enteras): cada punto de la
   * rejilla recibe un desplazamiento en (-0.5, 0.5), de modo que los puntos
   * siguen separados al menos GRID_STEP - 1 >= 2 unidades (Peso redondeado
   * >= 1) pero las coordenadas dejan de ser enteras (para la Property 2).
   */
  realCoords?: boolean;
}

interface ResolvedOptions {
  minStations: number;
  maxStations: number;
  minStages: number;
  maxStages: number;
  realCoords: boolean;
}

function resolveOptions(opts?: ValidMapOptions): ResolvedOptions {
  const minStations = Math.max(3, opts?.minStations ?? 3);
  const maxStations = Math.max(minStations, opts?.maxStations ?? 12);
  const minStages = Math.max(1, opts?.minStages ?? 1);
  const maxStages = Math.max(minStages, opts?.maxStages ?? 4);
  return {
    minStations,
    maxStations,
    minStages,
    maxStages,
    realCoords: opts?.realCoords ?? false,
  };
}

// Asigna a cada índice 0..n-1 un punto distinto de una rejilla cuadrada de
// paso GRID_STEP, recorriendo en orden de fila. Puntos distintos => distancia
// >= GRID_STEP entre cualesquiera dos.
function gridPoint(index: number, cols: number): { gx: number; gy: number } {
  const col = index % cols;
  const row = Math.floor(index / cols);
  return { gx: col * GRID_STEP, gy: row * GRID_STEP };
}

/**
 * Genera MapData que SIEMPRE pasan `loadMap`. Parametrizable por número de
 * Estaciones y de Etapas, y por coordenadas enteras o reales.
 */
export function arbitraryValidMap(opts?: ValidMapOptions): fc.Arbitrary<MapData> {
  const o = resolveOptions(opts);

  return fc
    .integer({ min: o.minStations, max: o.maxStations })
    .chain((n) => {
      // Número de Etapas: no puede exceder n - 2 (la Etapa 1 consume
      // exactamente 3 Estaciones y cada Etapa extra necesita al menos 1
      // Estación nueva). Además, como la Etapa 1 tiene EXACTAMENTE 3
      // Estaciones y todas las Estaciones posteriores van a Etapas >= 2, si
      // n > 3 hace falta m >= 2 para colocarlas.
      const maxStagesForN = Math.max(1, Math.min(o.maxStages, n - 2));
      const minStagesNeeded = n > 3 ? 2 : 1;
      const minStagesForN = Math.min(Math.max(o.minStages, minStagesNeeded), maxStagesForN);

      return fc.record({
        n: fc.constant(n),
        m: fc.integer({ min: minStagesForN, max: maxStagesForN }),
        // Tipos de las 3 Estaciones de la Etapa 1: forzamos >= 2 distintos
        // dando los dos primeros distintos y el tercero libre.
        stage1TypeA: fc.integer({ min: 0, max: SHAPE_TYPES.length - 1 }),
        stage1TypeBOffset: fc.integer({ min: 1, max: SHAPE_TYPES.length - 1 }),
        stage1TypeC: fc.integer({ min: 0, max: SHAPE_TYPES.length - 1 }),
        // Tipo de cada Estación posterior (índices 3..n-1).
        restTypes: fc.array(fc.integer({ min: 0, max: SHAPE_TYPES.length - 1 }), {
          minLength: Math.max(0, o.maxStations - 3),
          maxLength: Math.max(0, o.maxStations - 3),
        }),
        // Etapa de cada Estación posterior (se re-normaliza más abajo).
        restStageSeed: fc.array(fc.integer({ min: 0, max: 1_000_000 }), {
          minLength: Math.max(0, o.maxStations - 3),
          maxLength: Math.max(0, o.maxStations - 3),
        }),
        // Para cada Estación nueva, con qué Estación visible anterior se conecta.
        parentSeed: fc.array(fc.integer({ min: 0, max: 1_000_000 }), {
          minLength: Math.max(0, o.maxStations - 3),
          maxLength: Math.max(0, o.maxStations - 3),
        }),
        // Desplazamientos para coordenadas reales (si procede).
        jitterX: fc.array(fc.double({ min: -0.49, max: 0.49, noNaN: true }), {
          minLength: o.maxStations,
          maxLength: o.maxStations,
        }),
        jitterY: fc.array(fc.double({ min: -0.49, max: 0.49, noNaN: true }), {
          minLength: o.maxStations,
          maxLength: o.maxStations,
        }),
      });
    })
    .map((spec) => buildMap(spec, o));
}

interface MapSpec {
  n: number;
  m: number;
  stage1TypeA: number;
  stage1TypeBOffset: number;
  stage1TypeC: number;
  restTypes: number[];
  restStageSeed: number[];
  parentSeed: number[];
  jitterX: number[];
  jitterY: number[];
}

function buildMap(spec: MapSpec, o: ResolvedOptions): MapData {
  const { n, m } = spec;
  const cols = Math.max(1, Math.ceil(Math.sqrt(n)));

  // --- Etapas: EXACTAMENTE 3 Estaciones en la Etapa 1; stages 1..m sin saltos.
  // Las Estaciones 0,1,2 pertenecen a la Etapa 1 y NINGUNA otra, por lo que
  // todas las Estaciones 3..n-1 van a Etapas en 2..m. Reservamos una Estación
  // por cada Etapa 2..m (sin saltos) y el resto recibe una Etapa en 2..m según
  // la semilla. Cuando m = 1 no hay Estaciones libres (n = 3), así que el
  // bucle de reserva no se ejecuta.
  const stageOf: number[] = new Array(n).fill(1);
  const freeIndices: number[] = [];
  for (let i = 3; i < n; i++) freeIndices.push(i);

  // Reserva una Estación por cada Etapa 2..m (garantiza stages sin saltos).
  let cursor = 0;
  for (let stage = 2; stage <= m; stage++) {
    stageOf[freeIndices[cursor]] = stage;
    cursor++;
  }
  // Las Estaciones libres restantes reciben una Etapa cualquiera en 2..m
  // (nunca la Etapa 1, que debe quedarse con exactamente 3 Estaciones).
  for (let j = cursor; j < freeIndices.length; j++) {
    const idx = freeIndices[j];
    const seedPos = idx - 3;
    stageOf[idx] = 2 + (spec.restStageSeed[seedPos] % (m - 1));
  }

  // --- Coordenadas sobre la rejilla (distintas por construcción).
  const stations: StationData[] = [];
  for (let i = 0; i < n; i++) {
    const { gx, gy } = gridPoint(i, cols);
    const x = o.realCoords ? gx + spec.jitterX[i] : gx;
    const y = o.realCoords ? gy + spec.jitterY[i] : gy;
    stations.push({ id: i, x, y, type: typeForIndex(spec, i), stage: stageOf[i] });
  }

  // --- Aristas que garantizan la conexidad de cada G[V_k].
  const edges: EdgeData[] = [];
  const seen = new Set<string>();
  const addEdge = (u: number, v: number) => {
    if (u === v) return;
    const key = u < v ? `${u}-${v}` : `${v}-${u}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ u, v });
  };

  // Triángulo de la Etapa 1 (G[V_1] conexo).
  addEdge(0, 1);
  addEdge(1, 2);
  addEdge(0, 2);

  // Cada Estación nueva se conecta con una Estación ya visible: una cuya Etapa
  // sea <= la suya. Como siempre existen las 3 de la Etapa 1, el conjunto de
  // candidatos nunca está vacío y G[V_k] se mantiene conexo para toda k.
  for (let i = 3; i < n; i++) {
    const candidates: number[] = [];
    for (let j = 0; j < i; j++) {
      if (stageOf[j] <= stageOf[i]) candidates.push(j);
    }
    // candidates siempre contiene 0,1,2 (Etapa 1 <= cualquier Etapa).
    const parent = candidates[spec.parentSeed[i - 3] % candidates.length];
    addEdge(i, parent);
  }

  return { stations, edges };
}

function typeForIndex(spec: MapSpec, i: number): ShapeType {
  if (i === 0) return SHAPE_TYPES[spec.stage1TypeA % SHAPE_TYPES.length];
  if (i === 1) {
    // Distinto de la Estación 0 (offset >= 1), garantiza >= 2 tipos en V_1.
    return SHAPE_TYPES[(spec.stage1TypeA + spec.stage1TypeBOffset) % SHAPE_TYPES.length];
  }
  if (i === 2) return SHAPE_TYPES[spec.stage1TypeC % SHAPE_TYPES.length];
  return SHAPE_TYPES[spec.restTypes[i - 3] % SHAPE_TYPES.length];
}

// --- Helpers de comparación de GameMap (independientes del orden) -----------

/** Estación normalizada para comparar mapas con independencia del orden. */
export interface NormalizedStation {
  id: number;
  x: number;
  y: number;
  type: ShapeType;
  stage: number;
}

/** Avenida normalizada: extremos ordenados (u <= v) y Peso. */
export interface NormalizedAvenue {
  u: number;
  v: number;
  w: number;
}

/** Vista canónica de un GameMap para comparaciones de igualdad. */
export interface NormalizedMap {
  stations: NormalizedStation[];
  avenues: NormalizedAvenue[];
  stageCount: number;
}

interface GameMapLike {
  stations: ReadonlyMap<number, StationData>;
  avenues: readonly { u: number; v: number; w: number }[];
  stageCount: number;
}

/**
 * Produce una vista canónica de un GameMap: Estaciones ordenadas por id y
 * Avenidas con extremos ordenados (u <= v) y ordenadas lexicográficamente.
 * Dos GameMap equivalentes producen NormalizedMap estructuralmente iguales.
 */
export function normalizeMap(map: GameMapLike): NormalizedMap {
  const stations: NormalizedStation[] = [...map.stations.values()]
    .map((s) => ({ id: s.id, x: s.x, y: s.y, type: s.type, stage: s.stage }))
    .sort((a, b) => a.id - b.id);

  const avenues: NormalizedAvenue[] = map.avenues
    .map((a) => (a.u <= a.v ? { u: a.u, v: a.v, w: a.w } : { u: a.v, v: a.u, w: a.w }))
    .sort((a, b) => (a.u - b.u) || (a.v - b.v) || (a.w - b.w));

  return { stations, avenues, stageCount: map.stageCount };
}
