// ui/useLineDraw.ts — Gesto de trazado RICO de Líneas del Modo_Partida
// (feature partida-trazado, Req 1–6, 9).
//
// Hook PURO de interacción: traduce un gesto de arrastre con el ratón sobre el
// Board en uno o varios `LineEdit` (`create`/`extend`/`insert`) que emite por el
// callback `onEdit`. El hook NO muta Líneas, NO valida Avenidas ni cupos y NO
// aplica la edición: de eso se encarga el Core (`editLines`/`step`) cuando
// MatchView encole cada edit con `queueEdit` (Req 9, 10).
//
// Capacidades sobre el gesto mínimo anterior (que solo creaba una Línea de dos
// Estaciones):
//   1. Inserción por arrastre sobre una Línea existente: agarrar una Punta →
//      `extend`; agarrar un Tramo interior o Estación interior → `insert` en el
//      punto correcto (A—X—B) (Req 1, 2, 3).
//   2. Encadenado en un solo gesto: pasar por varias Estaciones en un único
//      arrastre continuo (Req 4).
//   3. Enganche tolerante a Estaciones cercanas (Radio_de_Enganche) y fantasma
//      de polilínea (Req 5, 6).
//
// La resolución "Punto_de_Agarre + chain → LineEdit(s)" se extrae a FUNCIONES
// PURAS (`classifyGrab`, `resolveEdits`, `nearestVisibleStation`) para poder
// probarlas sin DOM. El Modo_Evaluación (`LineEditor.tsx`) NO se toca.

import { useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { GameMap } from '../core/map'
import type { Line } from '../core/expanded'
import type { LineEdit } from '../core/lines'

/** Estación enganchable: id y centro en coordenadas del MAPA (V_k revelada). */
export interface VisibleStation {
  id: number
  x: number
  y: number
}

/**
 * Punto_de_Agarre resuelto en el `pointerdown` (Req 3):
 *   - `loose`: Estación que no pertenece a ninguna Línea → `create`.
 *   - `endpoint`: Punta (head o tail) de una Línea → `extend`.
 *   - `interior-station`: Estación interior de una Línea → `insert` con `index`
 *      = posición de la Estación agarrada (inserta A—X—agarrada).
 *   - `segment`: Tramo interior de una Línea → `insert` con `index` = posición
 *      del extremo derecho del Tramo (A—X—B).
 */
export type GrabPoint =
  | { kind: 'loose'; station: number }
  // `end` (feature edicion-partida, Fase 1): la Punta AGARRADA ('head' si la
  // Estación es la primera de la Línea, 'tail' si es la última). Se propaga al
  // `extend` para que la conexión crezca SIEMPRE desde la punta seleccionada.
  | { kind: 'endpoint'; line: number; station: number; end: 'head' | 'tail' }
  | { kind: 'interior-station'; line: number; station: number; index: number }
  | { kind: 'segment'; line: number; a: number; b: number; index: number }

/**
 * Agarre de un Tramo que el Board reporta desde la capa `line-hit` (Req 2, D6).
 * `index` es la posición de `b` en `line.stations` (extremo derecho del Tramo),
 * que es justo el `index` del `insert` A—X—B (Decisión D1).
 */
export interface LineSegmentGrab {
  lineId: number
  index: number
  a: number
  b: number
}

/** Fantasma de polilínea: ≥ 2 puntos (agarre → enganchadas → cursor), Req 5. */
export interface GhostPolyline {
  points: { x: number; y: number }[]
}

export interface LineDrawHandlers {
  onStationPointerDown: (id: number, e: ReactPointerEvent) => void
  onLineSegmentPointerDown: (grab: LineSegmentGrab, e: ReactPointerEvent) => void
  onBoardPointerMove: (p: { x: number; y: number }, e: ReactPointerEvent) => void
  onBoardPointerUp: (hit: { stationId: number | null }, e: ReactPointerEvent) => void
}

export interface UseLineDraw {
  /** Fantasma a dibujar durante el gesto, o `null` si no hay gesto activo. */
  ghostPolyline: GhostPolyline | null
  /** Estación_Candidata a resaltar bajo el cursor, o `null`. */
  candidateStationId: number | null
  handlers: LineDrawHandlers
}

/**
 * Radio_de_Enganche por defecto, en coordenadas del MAPA (Req 6, D8). ~2.5× el
 * radio visual de Estación (10): el cursor engancha sin apuntar al centro.
 */
export const RADIO_ENGANCHE = 28

// ---------------------------------------------------------------------------
// Funciones PURAS de resolución (sin DOM; testeables con ejemplos).
// ---------------------------------------------------------------------------

/**
 * Enganche tolerante (Req 6.1, 6.4, 6.5): devuelve el id de la Estación visible
 * más cercana al cursor si su distancia ≤ `radio`, o `null` si ninguna entra en
 * el Radio. Desempate determinista: a igual distancia gana el menor `id`. Solo
 * considera las Estaciones pasadas (V_k reveladas), nunca todo el mapa.
 */
export function nearestVisibleStation(
  cursor: { x: number; y: number },
  visibleStations: readonly VisibleStation[],
  radio: number = RADIO_ENGANCHE,
): number | null {
  let bestId: number | null = null
  let bestDist = Infinity
  for (const s of visibleStations) {
    const dx = s.x - cursor.x
    const dy = s.y - cursor.y
    const dist = Math.hypot(dx, dy)
    if (dist > radio) continue
    // Desempate determinista: menor distancia, y a igualdad el menor id.
    if (dist < bestDist || (dist === bestDist && (bestId === null || s.id < bestId))) {
      bestDist = dist
      bestId = s.id
    }
  }
  return bestId
}

/**
 * Clasifica el Punto_de_Agarre a partir del id de una Estación y las Líneas
 * vigentes (Req 3). Si la Estación es Punta o interior de VARIAS Líneas se
 * desempata así (feature edicion-partida, Fase 2):
 *   - si `preferLineId` está entre las Líneas que pasan por la Estación, GANA
 *     esa (la Línea SELECCIONADA): crear/extender operan sobre ella incluso en
 *     Estaciones de cruce;
 *   - si no hay selección activa (o la seleccionada no pasa por la Estación), se
 *     conserva el comportamiento por defecto: la de menor `line.id`.
 * Si no pertenece a ninguna Línea → `loose`.
 */
export function classifyGrab(
  stationId: number,
  lines: readonly Line[],
  preferLineId?: number | null,
): GrabPoint {
  // Orden determinista por id para desempatar ante varias Líneas; la Línea
  // SELECCIONADA (si pasa por la Estación) se coloca PRIMERA para que gane.
  const ordered = [...lines].sort((a, b) => {
    if (preferLineId != null) {
      if (a.id === preferLineId && b.id !== preferLineId) return -1
      if (b.id === preferLineId && a.id !== preferLineId) return 1
    }
    return a.id - b.id
  })
  for (const line of ordered) {
    const seq = line.stations
    const idx = seq.indexOf(stationId)
    if (idx === -1) continue
    const isHead = idx === 0
    const isTail = idx === seq.length - 1
    if (isHead || isTail) {
      // La Punta agarrada determina por dónde crece el `extend` (feature
      // edicion-partida, Fase 1). Si la Línea tiene una sola Estación, es a la
      // vez head y tail; se elige 'tail' para conservar el comportamiento previo
      // (adyacencia preferente a la cola).
      const end: 'head' | 'tail' = isTail ? 'tail' : 'head'
      return { kind: 'endpoint', line: line.id, station: stationId, end }
    }
    // Interior estricto: `insert` con index = posición de la Estación agarrada
    // (inserta la nueva ANTES de la agarrada: A—X—agarrada), index interior.
    return { kind: 'interior-station', line: line.id, station: stationId, index: idx }
  }
  return { kind: 'loose', station: stationId }
}

/**
 * Resuelve la secuencia de `LineEdit` al soltar, según el Punto_de_Agarre y el
 * `chain` de Estaciones_Candidatas enganchadas (Req 1–4, D7). Devuelve `[]`
 * (sin emitir nada) en las cancelaciones: chain vacío, mínimo no alcanzado o
 * destino que ya pertenece a la Línea.
 *
 *   - `loose`      → UN `create { stations: [agarre, ...chain] }` si hay ≥ 2.
 *   - `endpoint`   → una secuencia ordenada de `extend` (uno por Estación del
 *                     chain), omitiendo las ya presentes en la Línea.
 *   - `interior-station`/`segment` → UN `insert { line, index, station: chain[0] }`
 *                     con la PRIMERA candidata; las extra se ignoran (D7).
 */
export function resolveEdits(
  grab: GrabPoint,
  chain: readonly number[],
  lines: readonly Line[],
): LineEdit[] {
  if (grab.kind === 'loose') {
    const stations = [grab.station, ...chain]
    if (stations.length < 2) return []
    return [{ type: 'create', stations }]
  }

  if (grab.kind === 'endpoint') {
    const line = lines.find((l) => l.id === grab.line)
    if (line === undefined) return []
    const edits: LineEdit[] = []
    // Estaciones ya presentes en la Línea (incluye las que el propio chain va
    // añadiendo): no se duplican (Req 2.5, 4.3/4.4).
    const present = new Set<number>(line.stations)
    for (const station of chain) {
      if (present.has(station)) continue
      // `end` propaga la Punta agarrada para crecer SIEMPRE desde ella
      // (feature edicion-partida, Fase 1; evita el bug "borde opuesto").
      edits.push({ type: 'extend', line: grab.line, station, end: grab.end })
      present.add(station)
    }
    return edits
  }

  // K8 (Req 8.1-8.3): interior-station y segment se tratan como `loose`, NO
  // insertan. Emiten UN `create { stations: [stationId, ...chain] }`, donde
  // `stationId` es la Estación agarrada (interior-station) o el extremo derecho
  // del Tramo (segment, `grab.b`). Ya no se emite `insert` para ningún agarre.
  if (grab.kind === 'interior-station') {
    const stations = [grab.station, ...chain]
    if (stations.length < 2) return []
    return [{ type: 'create', stations }]
  }

  // grab.kind === 'segment'
  const stations = [grab.b, ...chain]
  if (stations.length < 2) return []
  return [{ type: 'create', stations }]
}

// ---------------------------------------------------------------------------
// Estado interno del gesto.
// ---------------------------------------------------------------------------

interface DragState {
  grab: GrabPoint
  cursor: { x: number; y: number } // coords del MAPA
  chain: number[] // Estaciones_Candidatas enganchadas tras el agarre (sin duplicar la última)
}

/** Estación de origen del agarre (para `segment` se usa el extremo derecho b). */
function grabStation(grab: GrabPoint): number {
  switch (grab.kind) {
    case 'loose':
      return grab.station
    case 'endpoint':
      return grab.station
    case 'interior-station':
      return grab.station
    case 'segment':
      return grab.b
  }
}

/**
 * Centro del Punto_de_Agarre para el fantasma: centro de la Estación agarrada
 * (loose/endpoint/interior-station) o punto medio del Tramo (segment).
 */
function grabAnchor(
  grab: GrabPoint,
  stationCenter: (id: number) => { x: number; y: number } | null,
): { x: number; y: number } | null {
  if (grab.kind === 'segment') {
    const a = stationCenter(grab.a)
    const b = stationCenter(grab.b)
    if (a === null || b === null) return null
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }
  return stationCenter(grab.station)
}

/**
 * Hook del Gesto_de_Trazado del Modo_Partida.
 *
 * @param map              Mapa para resolver centros de Estación (fantasma).
 * @param lines            Líneas vigentes (clasificación del agarre).
 * @param visibleStations  Estaciones enganchables (V_k reveladas), para el
 *                         enganche tolerante (Req 6.5).
 * @param onEdit           Callback al que se emite cada `LineEdit` resuelto.
 * @param selectedLineId   Línea SELECCIONADA (Fase 2): desempata el agarre en
 *                         Estaciones de cruce a favor de esta Línea.
 */
export function useLineDraw(
  map: GameMap,
  lines: readonly Line[],
  visibleStations: readonly VisibleStation[],
  onEdit: (edit: LineEdit) => void,
  // feature edicion-partida (Fase 2): id de la Línea SELECCIONADA. Cuando la
  // Estación agarrada pertenece a varias Líneas, el agarre se resuelve sobre
  // ESTA. ADITIVO: si es `null`/ausente, el desempate sigue siendo por menor id.
  selectedLineId?: number | null,
): UseLineDraw {
  const [drag, setDrag] = useState<DragState | null>(null)

  // K9 (Req 9.2, 9.3): marca de "cancelar al soltar". Se activa cuando el cursor
  // vuelve a la Estación de origen con el chain vacío (el gesto se deshizo por
  // completo); al soltar se descarta sin emitir ningún edit. Es un ref de control
  // de flujo del gesto, no estado React (no dispara render).
  const cancelOnUpRef = useRef(false)

  // Presionar sobre una Estación clasifica el agarre e inicia el gesto. Solo
  // ratón (Req D10): en táctil/lápiz no se traza (se reserva desplazar/zoom).
  const onStationPointerDown = (id: number, e: ReactPointerEvent): void => {
    if (e.pointerType !== 'mouse') return
    const station = map.stations.get(id)
    if (station === undefined) return
    const grab = classifyGrab(id, lines, selectedLineId)
    setDrag({ grab, cursor: { x: station.x, y: station.y }, chain: [] })
  }

  // Presionar sobre un Tramo (capa `line-hit`) inicia un gesto de `insert`.
  const onLineSegmentPointerDown = (grab: LineSegmentGrab, e: ReactPointerEvent): void => {
    if (e.pointerType !== 'mouse') return
    const a = map.stations.get(grab.a)
    const b = map.stations.get(grab.b)
    if (a === undefined || b === undefined) return
    setDrag({
      grab: { kind: 'segment', line: grab.lineId, a: grab.a, b: grab.b, index: grab.index },
      cursor: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      chain: [],
    })
  }

  // Mover el puntero actualiza el cursor, recalcula la Estación_Candidata con
  // enganche tolerante y, si cambia respecto a la última enganchada, la añade al
  // chain sin duplicar la última (Req 4.4, 6.1).
  const onBoardPointerMove = (p: { x: number; y: number }): void => {
    if (drag === null) return
    const candidate = nearestVisibleStation(p, visibleStations)
    setDrag((prev) => {
      if (prev === null) return prev
      let chain = prev.chain
      if (candidate !== null) {
        const origin = grabStation(prev.grab)
        const last = chain.length > 0 ? chain[chain.length - 1] : origin
        const penultimate = chain.length >= 2 ? chain[chain.length - 2] : null
        if (chain.length > 0 && candidate === penultimate) {
          // K9 (Req 9.1): el cursor retrocede a la penúltima enganchada → deshacer
          // el último segmento (pop) en lugar de añadir la candidata.
          chain = chain.slice(0, -1)
          cancelOnUpRef.current = false
        } else if (chain.length === 0 && candidate === origin) {
          // K9 (Req 9.2): vuelta al origen con el chain vacío → marcar para
          // cancelar al soltar.
          cancelOnUpRef.current = true
        } else if (candidate !== last && candidate !== origin) {
          // Enganche normal: añade la candidata sin duplicar la última ni el origen.
          chain = [...chain, candidate]
          cancelOnUpRef.current = false
        }
      }
      return { ...prev, cursor: p, chain }
    })
  }

  // Soltar: ancla el destino a la Estación_Candidata bajo el cursor (o al
  // `stationId` que el Board resolvió) y resuelve los edits. Si no hay nada que
  // emitir, el gesto se cancela sin cambios (Req 1.3, 2.5, 4.6).
  const onBoardPointerUp = (hit: { stationId: number | null }): void => {
    if (drag === null) return
    // K9 (Req 9.3): si el gesto se marcó para cancelar (volvió al origen con el
    // chain vacío), no se emite ningún edit; se limpia el ref y el estado.
    if (cancelOnUpRef.current) {
      cancelOnUpRef.current = false
      setDrag(null)
      return
    }
    // Candidata anclada al soltar: la más cercana al cursor dentro del Radio;
    // si no hay, se usa la Estación que el Board reporta bajo el cursor.
    const anchored = nearestVisibleStation(drag.cursor, visibleStations) ?? hit.stationId
    let chain = drag.chain
    const origin = grabStation(drag.grab)
    if (anchored !== null && anchored !== origin) {
      const last = chain.length > 0 ? chain[chain.length - 1] : null
      if (anchored !== last) chain = [...chain, anchored]
    }
    const edits = resolveEdits(drag.grab, chain, lines)
    for (const edit of edits) onEdit(edit)
    cancelOnUpRef.current = false
    setDrag(null)
  }

  // Estación_Candidata a resaltar en cada render (Req 6.2, 6.3): la más cercana
  // al cursor dentro del Radio, o `null` si no hay gesto o ninguna entra.
  const candidateStationId = useMemo(() => {
    if (drag === null) return null
    return nearestVisibleStation(drag.cursor, visibleStations)
  }, [drag, visibleStations])

  // Fantasma de polilínea: [puntoAgarre, ...centros(chain), cursor] (Req 5).
  const ghostPolyline = useMemo<GhostPolyline | null>(() => {
    if (drag === null) return null
    const center = (id: number): { x: number; y: number } | null => {
      const s = map.stations.get(id)
      return s === undefined ? null : { x: s.x, y: s.y }
    }
    const anchor = grabAnchor(drag.grab, center)
    if (anchor === null) return null
    const points: { x: number; y: number }[] = [anchor]
    for (const id of drag.chain) {
      const c = center(id)
      if (c !== null) points.push(c)
    }
    points.push(drag.cursor)
    return { points }
  }, [drag, map])

  return {
    ghostPolyline,
    candidateStationId,
    handlers: {
      onStationPointerDown,
      onLineSegmentPointerDown,
      onBoardPointerMove,
      onBoardPointerUp,
    },
  }
}
