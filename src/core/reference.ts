// core/reference.ts — Módulo PURO de la Red_Referencia (Req 6, Req 4).
//
// Este módulo NO depende de React ni de ninguna capa de UI. Provee:
//
//   - `serializeReference(lines)`: serializa un conjunto de Líneas al formato del
//     Archivo_Referencia (`{ version: 1, lines }`) como texto JSON legible, en
//     UTF-8 SIN BOM (el string nunca empieza con `\uFEFF`).
//
//   - `parseReference(input)`: lee un texto JSON O un objeto ya parseado y
//     valida que sea un Archivo_Referencia bien formado (`version === 1` y
//     `lines` como arreglo de Líneas válidas). NUNCA lanza: ante JSON mal
//     formado, campos faltantes o tipos erróneos devuelve `{ ok: false, error }`
//     con un mensaje en español.
//
//   - `unreachablePassengers(reference, map, passengers)`: cuenta cuántos
//     Pasajeros no tienen ruta en la Red_Referencia, esto es, aquellos cuyo
//     `playerDistToType(reference, map, origin, type)` es `Infinity` (Req 4.1).
//
// La métrica de alcanzabilidad es EXACTAMENTE la misma que usa el jugador
// (`playerDistToType` de `./expanded`): la Red_Referencia "son unas líneas más".

import type { Line } from './expanded';
import { playerDistToType } from './expanded';
import type { GameMap, ShapeType } from './map';

/** Formato persistido del Archivo_Referencia. `version` permite evolucionar. */
export interface ReferenceFile {
  version: 1;
  lines: Line[];
}

/** Resultado de `parseReference`: éxito con las Líneas o error controlado. */
export type ParseResult =
  | { ok: true; lines: Line[] }
  | { ok: false; error: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Serializa las Líneas de referencia al formato del Archivo_Referencia.
 *
 * Produce texto JSON indentado (legible) con la forma `{ version: 1, lines }`.
 * `JSON.stringify` nunca antepone un BOM, de modo que el string resultante es
 * UTF-8 sin BOM (no comienza con `\uFEFF`), cumpliendo el Req 6.1.
 */
export function serializeReference(lines: readonly Line[]): string {
  const file: ReferenceFile = { version: 1, lines: lines.map(normalizeLine) };
  return JSON.stringify(file, null, 2);
}

// Copia una Línea preservando solo sus campos conocidos y en orden estable.
function normalizeLine(line: Line): Line {
  return {
    id: line.id,
    color: line.color,
    stations: [...line.stations],
    closed: line.closed,
  };
}

/**
 * Valida y parsea un Archivo_Referencia. Acepta:
 *   - un string con el texto JSON del archivo, o
 *   - un objeto ya parseado (p. ej. el resultado de `import ... from '*.json'`).
 *
 * NUNCA lanza. Devuelve `{ ok: false, error }` (mensaje en español) ante JSON
 * mal formado, `version` distinta de 1, `lines` ausente o no-arreglo, o
 * cualquier Línea con campos faltantes o de tipo erróneo (Req 6.4).
 */
export function parseReference(input: unknown | string): ParseResult {
  // 1. Si es texto, intentamos parsear el JSON sin que una excepción escape.
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      return { ok: false, error: 'El archivo de referencia no es un JSON válido.' };
    }
  }

  // 2. Estructura general del Archivo_Referencia.
  if (!isPlainObject(data)) {
    return { ok: false, error: 'El archivo de referencia debe ser un objeto.' };
  }
  if (data.version !== 1) {
    return { ok: false, error: 'El campo "version" del archivo de referencia debe ser 1.' };
  }
  if (!Array.isArray(data.lines)) {
    return { ok: false, error: 'Falta el campo "lines" o no es un arreglo.' };
  }

  // 3. Cada Línea debe estar bien formada.
  const lines: Line[] = [];
  for (let i = 0; i < data.lines.length; i++) {
    const parsed = parseLine(data.lines[i], i);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    lines.push(parsed.line);
  }

  return { ok: true, lines };
}

type LineResult = { ok: true; line: Line } | { ok: false; error: string };

// Valida una Línea: `id:number`, `color:string`, `stations:number[]`,
// `closed:boolean`. Mensajes en español que señalan el índice problemático.
function parseLine(raw: unknown, index: number): LineResult {
  if (!isPlainObject(raw)) {
    return { ok: false, error: `La línea en el índice ${index} no es un objeto.` };
  }
  if (typeof raw.id !== 'number' || !Number.isFinite(raw.id)) {
    return { ok: false, error: `La línea en el índice ${index} tiene un "id" inválido: debe ser un número.` };
  }
  if (typeof raw.color !== 'string') {
    return { ok: false, error: `La línea en el índice ${index} tiene un "color" inválido: debe ser una cadena.` };
  }
  if (!Array.isArray(raw.stations) || !raw.stations.every((s) => typeof s === 'number' && Number.isFinite(s))) {
    return { ok: false, error: `La línea en el índice ${index} tiene un "stations" inválido: debe ser un arreglo de números.` };
  }
  if (typeof raw.closed !== 'boolean') {
    return { ok: false, error: `La línea en el índice ${index} tiene un "closed" inválido: debe ser booleano.` };
  }
  return {
    ok: true,
    line: {
      id: raw.id,
      color: raw.color,
      stations: [...(raw.stations as number[])],
      closed: raw.closed,
    },
  };
}

/**
 * Cuenta cuántos Pasajeros NO tienen ruta en la Red_Referencia (Req 4.1).
 *
 * Un Pasajero `(origin, type)` es inalcanzable cuando
 * `playerDistToType(reference, map, origin, type) === Infinity`, es decir,
 * cuando su Estación de origen no está en ninguna Línea de la referencia o no
 * existe ruta hasta una Estación de su Tipo destino. Devuelve ese conteo.
 */
export function unreachablePassengers(
  reference: readonly Line[],
  map: GameMap,
  passengers: readonly { origin: number; type: ShapeType }[],
): number {
  let count = 0;
  for (const p of passengers) {
    if (playerDistToType(reference, map, p.origin, p.type) === Infinity) count++;
  }
  return count;
}
