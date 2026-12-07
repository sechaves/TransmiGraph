// ui/lineOffsets.ts — Offsets perpendiculares deterministas por tramo (Req 7).
//
// Cuando dos o más Líneas recorren el mismo Tramo_Compartido (par de Estaciones
// consecutivas), el Board necesita dibujarlas separadas para que no se tapen.
// Este módulo calcula, de forma PURA y DETERMINISTA, qué desplazamiento
// perpendicular corresponde a cada Línea en cada tramo. NO depende de las
// coordenadas del mapa: solo de qué Líneas comparten cada tramo. El Board
// (Task 7.2) traduce el offset con signo a un vector perpendicular al tramo.
//
// MODELO DE TRAMO. Un "tramo" es un par NO DIRIGIDO de ids de Estación
// consecutivos a lo largo de una Línea. Para una Línea con
// `stations = [a, b, c]` los tramos son {a,b} y {b,c}; si además `closed` es
// `true` se añade el tramo de cierre {c,a} (última con primera). La clave
// canónica de un tramo es `${min}-${max}` de los dos ids, de modo que el mismo
// tramo recorrido en sentidos opuestos cuenta como uno solo (determinismo).
//
// FÓRMULA DE OFFSET (centrada). Si k Líneas comparten un tramo, se ordenan por
// `id` ascendente (desempate determinista) y a la i-ésima (0-based) se le asigna
//
//     offset_i = (i - (k - 1) / 2) * SPACING
//
// Así los offsets quedan centrados en 0 y simétricos:
//   - k = 1 → [0]
//   - k = 2 → [-SPACING/2, +SPACING/2]
//   - k = 3 → [-SPACING, 0, +SPACING]
//   - k = 4 → [-1.5·SPACING, -0.5·SPACING, +0.5·SPACING, +1.5·SPACING]
//
// `SPACING` por defecto es 6 px (coincide con el grosor de trazo del Board).
//
// API. `computeLineOffsets(lines, spacing?)` devuelve un `LineOffsets`:
//   - `.byTramo`: `Map<string, Map<number, number>>` — tramoKey → (lineId → offset).
//   - `.offsetFor(stationA, stationB, lineId)`: consulta cómoda (0 si la Línea
//      no recorre ese tramo). El orden de A y B es indiferente (tramo no dirigido).
// El Board puede usar la que prefiera; `offsetFor` es la pensada para dibujar.

import type { Line } from '../core/expanded';

/** Separación por defecto entre Líneas paralelas de un mismo tramo, en px. */
export const DEFAULT_SPACING = 6;

/** Resultado consultable de `computeLineOffsets`. */
export interface LineOffsets {
  /**
   * Mapa principal: clave canónica de tramo (`"min-max"`) → (lineId → offset).
   * Solo contiene los tramos efectivamente recorridos por alguna Línea.
   */
  readonly byTramo: ReadonlyMap<string, ReadonlyMap<number, number>>;
  /**
   * Offset perpendicular (con signo) de `lineId` en el tramo no dirigido
   * {stationA, stationB}. Devuelve 0 si esa Línea no recorre el tramo (incluye
   * el caso de una sola Línea en el tramo, cuyo offset centrado es 0).
   */
  offsetFor(stationA: number, stationB: number, lineId: number): number;
}

/** Clave canónica no dirigida de un tramo: `"min-max"` de los dos ids. */
export function tramoKey(a: number, b: number): string {
  return a <= b ? `${a}-${b}` : `${b}-${a}`;
}

/** Devuelve los tramos no dirigidos de una Línea (incluye el cierre si `closed`). */
function lineTramos(line: Line): Array<[number, number]> {
  const tramos: Array<[number, number]> = [];
  const { stations } = line;
  for (let i = 0; i + 1 < stations.length; i++) {
    tramos.push([stations[i], stations[i + 1]]);
  }
  if (line.closed && stations.length >= 2) {
    tramos.push([stations[stations.length - 1], stations[0]]);
  }
  return tramos;
}

/**
 * Calcula los offsets perpendiculares deterministas de cada Línea en cada
 * tramo compartido. Función PURA: misma entrada → misma salida; no muta nada.
 *
 * @param lines   Líneas de la red del jugador.
 * @param spacing Separación entre Líneas paralelas (por defecto {@link DEFAULT_SPACING}).
 */
export function computeLineOffsets(
  lines: readonly Line[],
  spacing: number = DEFAULT_SPACING,
): LineOffsets {
  // 1) Agrupar: por cada tramo, el CONJUNTO de lineIds que lo recorren. Se usa
  //    un Set para que un tramo repetido dentro de una misma Línea (p. ej. ida
  //    y vuelta sobre el mismo par) no cuente la Línea dos veces.
  const tramoToLineIds = new Map<string, Set<number>>();
  for (const line of lines) {
    for (const [a, b] of lineTramos(line)) {
      const key = tramoKey(a, b);
      let set = tramoToLineIds.get(key);
      if (set === undefined) {
        set = new Set<number>();
        tramoToLineIds.set(key, set);
      }
      set.add(line.id);
    }
  }

  // 2) Para cada tramo, ordenar las Líneas por id ascendente (determinista) y
  //    asignar offsets centrados: offset_i = (i - (k-1)/2) * spacing.
  const byTramo = new Map<string, Map<number, number>>();
  for (const [key, lineIdSet] of tramoToLineIds) {
    const sortedIds = [...lineIdSet].sort((x, y) => x - y);
    const k = sortedIds.length;
    const perLine = new Map<number, number>();
    for (let i = 0; i < k; i++) {
      perLine.set(sortedIds[i], (i - (k - 1) / 2) * spacing);
    }
    byTramo.set(key, perLine);
  }

  return {
    byTramo,
    offsetFor(stationA: number, stationB: number, lineId: number): number {
      const perLine = byTramo.get(tramoKey(stationA, stationB));
      if (perLine === undefined) return 0;
      return perLine.get(lineId) ?? 0;
    },
  };
}
