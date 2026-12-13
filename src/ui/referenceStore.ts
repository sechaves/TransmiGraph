// ui/referenceStore.ts — Flujo de guardado de la Red_Referencia (Req 5, Req 4.2).
//
// Este módulo concentra la LÓGICA de "Guardar como óptima" del Modo_Diseño en
// una función testeable en aislamiento, `guardarReferencia(lines, map)`. El
// botón de GamePage solo la invoca y muestra el Aviso que devuelve; así la
// parte difícil (validar la red, serializar, persistir y disparar la descarga)
// se prueba sin simular el trazado de líneas dentro del LineEditor.
//
// Decisión (ver design.md §3): persistencia por DOBLE vía en navegador:
//   - `localStorage` con la clave `REFERENCE_STORAGE_KEY` (fuente de verdad en
//     runtime; lectura inmediata sin recargar).
//   - Descarga del JSON (Blob + <a download>) para que el usuario lo versione
//     en `src/data/referencia-bogota.json`.
//
// La VALIDACIÓN usa el mismo conjunto de Pasajeros de evaluación que el resto
// del juego: se genera P del MAPA COMPLETO (Etapa m) con la Semilla por defecto
// (`buildSchedule(map, map.stageCount)` + `generatePassengers`), igual que hace
// el LineEditor, y se rechaza el guardado si `unreachablePassengers > 0`
// (Req 4.1, 4.2). La métrica de alcanzabilidad es `playerDistToType`, la misma
// que puntúa al jugador: la Red_Referencia "son unas líneas más".

import type { Line } from '../core/expanded'
import type { GameMap } from '../core/map'
import { buildSchedule, generatePassengers } from '../core/passengers'
import { parseReference, serializeReference, unreachablePassengers } from '../core/reference'
import { DEFAULT_EVALUATION_SEED } from './LineEditor'
// Archivo_Referencia versionado en el repo (placeholder `{ version: 1, lines: [] }`
// por defecto). Este import estático es el VALOR POR DEFECTO que carga
// `cargarReferencia` cuando no hay nada útil en `localStorage`. Se REEMPLAZA
// cuando el usuario pulsa "Guardar como óptima" (ver `guardarReferencia`) y
// coloca el JSON descargado en `src/data/referencia-bogota.json`. Mientras siga
// vacío (`lines: []`), `cargarReferencia` devuelve `undefined` ⇒ modo clásico.
import referenciaBogota from '../data/referencia-bogota.json'

/** Clave de `localStorage` donde persiste la Red_Referencia (design.md §3). */
export const REFERENCE_STORAGE_KEY = 'transmigraph:referencia-bogota'

/** Nombre del archivo descargado y ruta sugerida para versionarlo en el repo. */
export const REFERENCE_FILE_NAME = 'referencia-bogota.json'
export const REFERENCE_REPO_PATH = 'src/data/referencia-bogota.json'

/** Resultado del flujo de guardado: éxito con el JSON o error controlado. */
export type GuardarResult =
  | { ok: true; json: string; mensaje: string }
  | { ok: false; error: string }

/**
 * Valida, serializa y persiste la Red_Referencia a partir de las Líneas
 * trazadas en el Modo_Diseño. NO lanza: devuelve siempre un `GuardarResult`.
 *
 *  1. Genera P del mapa completo (Etapa m) con la Semilla por defecto y valida
 *     con `unreachablePassengers`. Si hay Pasajeros sin ruta, RECHAZA el
 *     guardado y devuelve `{ ok: false, error }` en español (Req 4.2).
 *  2. Si la red es completa, serializa con `serializeReference`, persiste en
 *     `localStorage` y dispara la descarga del JSON (Req 5.2, 5.3, 5.4).
 *
 * La descarga se delega en `descargarJson`, inyectable para poder probar el
 * flujo sin tocar el DOM real.
 */
export function guardarReferencia(
  lines: readonly Line[],
  map: GameMap,
  descargar: (nombre: string, contenido: string) => void = descargarJson,
): GuardarResult {
  // 1. Conjunto de Pasajeros de evaluación: mapa completo (Etapa m), Semilla fija.
  const schedule = buildSchedule(map, map.stageCount)
  const passengers = generatePassengers(DEFAULT_EVALUATION_SEED, map, schedule)

  // 2. Validación de alcanzabilidad (Req 4.1, 4.2).
  const sinRuta = unreachablePassengers(lines, map, passengers)
  if (sinRuta > 0) {
    return {
      ok: false,
      error:
        `La red de referencia deja ${sinRuta} pasajero(s) sin ruta; ` +
        'conecta todos los tipos antes de guardarla.',
    }
  }

  // 3. Serializa y persiste (Req 5.2, 5.3).
  const json = serializeReference(lines)
  try {
    window.localStorage.setItem(REFERENCE_STORAGE_KEY, json)
  } catch {
    // Si localStorage no está disponible, seguimos con la descarga: el usuario
    // aún puede versionar el archivo. No es un fallo del guardado.
  }

  // 4. Dispara la descarga del JSON (Req 5.3, 5.4).
  descargar(REFERENCE_FILE_NAME, json)

  return {
    ok: true,
    json,
    mensaje:
      'Red de referencia guardada. Se descargó ' +
      `"${REFERENCE_FILE_NAME}": colócalo en ${REFERENCE_REPO_PATH} ` +
      'para versionarlo en el repositorio.',
  }
}

/**
 * Dispara la descarga de `contenido` como un archivo `nombre` creando un Blob,
 * un `<a download>` temporal y simulando un clic. Implementación por defecto de
 * `guardarReferencia`; las pruebas pueden inyectar un doble para no tocar el DOM.
 */
export function descargarJson(nombre: string, contenido: string): void {
  const blob = new Blob([contenido], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/**
 * Carga la Red_Referencia para la partida real (Req 7.1, 7.4, 6.2, 6.4).
 *
 * Orden de resolución (design.md §4 — Consumo en la partida):
 *   1. `localStorage[REFERENCE_STORAGE_KEY]`: si existe y `parseReference` lo
 *      valida con ≥ 1 Línea, devuelve esas Líneas (fuente de verdad en runtime,
 *      lo que el usuario acaba de guardar en la sesión).
 *   2. Si no hay en `localStorage` o no parsea, intenta el import estático del
 *      Archivo_Referencia versionado (`src/data/referencia-bogota.json`) vía
 *      `parseReference`; si tiene ≥ 1 Línea, las devuelve.
 *   3. Si nada da Líneas útiles (p. ej. el placeholder vacío `lines: []`),
 *      devuelve `undefined` ⇒ la partida evalúa en MODO CLÁSICO.
 *
 * NUNCA lanza: cualquier error (localStorage no disponible, JSON corrupto,
 * import inválido) se traduce en el fallback correspondiente y, en último
 * término, en `undefined`. Una referencia vacía NO es útil: `undefined`
 * significa "sin referencia" y `createGame` se comporta de forma clásica.
 */
export function cargarReferencia(): Line[] | undefined {
  // 1. localStorage (lo guardado por el usuario en la sesión).
  try {
    const guardado = window.localStorage.getItem(REFERENCE_STORAGE_KEY)
    if (guardado !== null) {
      const parsed = parseReference(guardado)
      if (parsed.ok && parsed.lines.length >= 1) return parsed.lines
    }
  } catch {
    // localStorage no disponible o inaccesible: caemos al import estático.
  }

  // 2. Import estático del Archivo_Referencia versionado.
  try {
    const parsed = parseReference(referenciaBogota)
    if (parsed.ok && parsed.lines.length >= 1) return parsed.lines
  } catch {
    // El import estático no es un Archivo_Referencia válido: modo clásico.
  }

  // 3. Nada útil (p. ej. el placeholder vacío): modo clásico.
  return undefined
}
