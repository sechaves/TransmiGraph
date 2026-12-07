// ui/LineEditor.tsx — Line_Editor del Modo_Evaluación (Req 15, Task 10.2).
//
// El Line_Editor permite TRAZAR la red del jugador sobre un mapa cargado y
// delega TODA la mutación de Líneas en `editLines` (core/lines.ts), que es pura.
// Este componente solo vive la interacción (clics, selección, botones) y el
// despliegue del Aviso que `editLines` devuelve (Req 15.16).
//
// MODO_EVALUACIÓN (Req 15): el estado editable es `{ lines, map }` SIN `buses`
// ni `retiring`. Así `editLines` trata cada edición en Modo_Evaluación: borrar
// elimina la Línea de inmediato (Req 15.3) y nunca aparecen Avisos de retirada.
//
// INTERACCIÓN POR ARRASTRE (Task 3.2, Req 2.1-2.7; modo por defecto):
//   El jugador MANTIENE pulsado el ratón sobre una Estación origen, arrastra y
//   SUELTA sobre otra Estación destino (estilo Mini Metro). Comportamiento:
//     - pointerdown sobre Estación → inicia un Arrastre desde esa Estación. Si
//       hay una Línea seleccionada y la Estación es una de sus Puntas, el
//       Arrastre EXTIENDE esa Línea (activeLine = esa Línea). Si no, inicia el
//       trazo de una Línea NUEVA (activeLine = null).
//     - pointermove → actualiza el `ghostSegment` (centro de la Estación origen
//       → cursor) para ver el trazo fantasma (Req 2.2).
//     - pointerup sobre OTRA Estación (destino ≠ origen):
//         · sin Línea activa → `editLines({ type:'create', stations:[origen,destino] })`.
//         · con Línea activa (ya hay una "Línea en construcción") →
//           `editLines({ type:'extend', line, station:destino })`.
//       ENCADENADO: tras un `create` correcto, la Línea recién creada pasa a ser
//       la "Línea en construcción" y el destino pasa a ser el nuevo origen. Así,
//       si el jugador SIGUE arrastrando desde esa última Punta a una nueva
//       Estación, se EXTIENDE la MISMA Línea (Req 2.4), encadenando el trazo.
//     - pointerup FUERA de Estación, o sobre la MISMA Estación origen → CANCELA
//       sin tocar las Líneas (Req 2.3); se limpia el fantasma.
//     - Solo ratón: se filtra `pointerType === 'mouse'` (táctil fuera del MVP, Req 2.7).
//   El Aviso que devuelva `editLines` se muestra conservando el estado previo
//   (Req 2.6), igual que en el Modo_Clic (la pureza de `editLines` lo garantiza).
//
// MODO_CLIC (Req 2.5; alternativa conmutable; clics, sin drag):
//   - Trazar (create): con "Trazar" activo, se hace clic sucesivo en Estaciones.
//     Cada clic añade la Estación a una secuencia pendiente (el "trazo"); al
//     pulsar "Crear línea" se arma `{ type: 'create', stations }` y se delega en
//     `editLines`. Si un par no es Avenida, `editLines` devuelve NO_AVENUE y se
//     muestra el Aviso (Req 15.2). La validación de Avenidas vive en el Core.
//   - Seleccionar: con "Seleccionar" activo, un clic en una Línea de la lista la
//     selecciona para extender/acortar/cerrar/borrar.
//   - Extender (extend): con una Línea seleccionada y "Extender" activo, un clic
//     en una Estación arma `{ type: 'extend', line, station }`.
//   - Acortar (shorten): botones "Acortar por el inicio/fin" (head/tail).
//   - Cerrar ciclo (close) y Borrar (delete): botones.
//
// SEMILLA FIJA (Req 15.9): el estado `seed` es un entero fijo y visible. Lo
// consume el botón Evaluar (abajo), que genera P con `seed`, el `map`, la Etapa
// `stage` y las `lines`.
//
// BOTÓN EVALUAR (Task 10.3, Req 15.5-15.7, 10.1, 11.2, 18.3): al pulsarlo, el
// componente construye el `Schedule` de la Etapa vigente, genera P con la
// Semilla fija (`buildSchedule` + `generatePassengers`) y llama a `evaluate(P,
// map, stage, lines)`. El resultado (Estrellas, S*, S_H, r, nº de Pasajeros y
// Entregados) se muestra en un panel marcado con `data-eval-result` y los
// Caminos_Óptimos devueltos se resaltan sobre el Board vía su prop
// `optimalPaths`. El panel solo aparece tras evaluar; en Modo_Evaluación se
// muestra la puntuación (ocultarla es cosa del Modo_Partida, Task 13).
//
// ONREADY: el componente sigue elevando su estado vigente (`lines`, `map`,
// `stage`, `seed`) mediante el callback opcional `onReady` cada vez que cambia,
// y lo expone en el DOM con atributos `data-*`.

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { JSX, PointerEvent as ReactPointerEvent } from 'react'
import type { GameMap, ShapeType } from '../core/map'
import type { Line } from '../core/expanded'
import { playerPathToType } from '../core/expanded'
import {
  editLines,
  MAX_LINES,
  type EditableState,
  type LineEdit,
  type Notice,
} from '../core/lines'
import { buildSchedule, generatePassengers, type Passenger } from '../core/passengers'
import { evaluate, type EvalResult } from '../core/evaluate'
import { computeUnreachable } from './unreachable'
import { Board, type OptimalPathView } from './Board'
import { waitingSymbols } from './passengerSymbols'
import { Legend } from './Legend'
import { useLineHistory } from './editor/useLineHistory'

/** Semilla fija del Modo_Evaluación (Req 15.9). Entero que inicializa mulberry32. */
export const DEFAULT_EVALUATION_SEED = 12345

/**
 * Estado del Modo_Evaluación que la Task 10.3 necesita para invocar `evaluate`
 * y dibujar los Caminos_Óptimos. El Line_Editor lo eleva vía `onReady` (y lo
 * refleja en el DOM) cada vez que cambia.
 */
export interface EvaluationState {
  /** Líneas trazadas por el jugador. */
  lines: readonly Line[]
  /** Mapa cargado (ya validado por `loadMap`). */
  map: GameMap
  /** Etapa k mostrada por el Board (Req 15.8: m por defecto). */
  stage: number
  /** Semilla fija con la que se genera P (Req 15.9). */
  seed: number
}

export interface LineEditorProps {
  /** Mapa cargado (ya validado por `loadMap`). */
  map: GameMap
  /** Semilla fija inicial (Req 15.9). Por defecto `DEFAULT_EVALUATION_SEED`. */
  seed?: number
  /**
   * Se invoca con el estado vigente cada vez que cambia (Líneas, Etapa o
   * Semilla). Lo usará la Task 10.3 para añadir el botón Evaluar sin tocar la
   * estructura de este componente.
   */
  onReady?: (state: EvaluationState) => void
  /**
   * Se invoca al pulsar Evaluar con el resultado y el contexto con el que se
   * calculo (mapa, etapa, lineas, nº de pasajeros). Lo usa GamePage para
   * mostrar la pantalla de resultado dedicada. El panel interno de resultado
   * se mantiene para las pruebas, pero puede ocultarse con `hideResultPanel`.
   */
  onEvaluate?: (payload: EvaluationOutcome) => void
  /** Si es true, no renderiza el panel de resultado interno (lo muestra GamePage). */
  hideResultPanel?: boolean
}

/** Resultado de una evaluacion mas el contexto para dibujarlo fuera del editor. */
export interface EvaluationOutcome {
  result: EvalResult
  map: GameMap
  stage: number
  lines: readonly Line[]
  optimalPaths: OptimalPathView[]
  passengerCount: number
  /** Orígenes a resaltar como Estación_Inalcanzable (Req 6.1). */
  unreachableStationIds: readonly number[]
  /** Nº de Pasajeros inalcanzables (d_H = ∞) para el recuento (Req 6.2). */
  unreachableCount: number
}

// --- Reducer del Modo_Evaluación -----------------------------------------
//
// El estado es `{ lines, map }` (EditableState sin buses ni retiring). Cada
// acción del usuario se traduce en un `LineEdit` y se aplica con `editLines`;
// el Aviso resultante se guarda para que la UI lo muestre. El cambio de Etapa
// (Req 15.11) elimina las Líneas con alguna Estación fuera de V_k.

interface EditorModel {
  state: EditableState
  stage: number
  /** Último Aviso devuelto por `editLines`, o `null` si la última edición fue limpia. */
  notice: Notice | null
}

type EditorAction =
  | { type: 'EDIT'; edit: LineEdit }
  | { type: 'SET_STAGE'; stage: number }
  | { type: 'CLEAR_NOTICE' }
  // Restaura un snapshot de Líneas desde el Historial_de_Edición (Deshacer/
  // Rehacer, Req 8.1, 8.2). NO pasa por `editLines`: es una restitución directa
  // del arreglo de Líneas que ya fue válido, no una edición nueva del usuario.
  | { type: 'SET_LINES'; lines: Line[] }

/** Conjunto de ids de Estación visibles en la Etapa k (V_k). */
function visibleIdSet(map: GameMap, stage: number): Set<number> {
  return new Set(map.visibleAt(stage).map((s) => s.id))
}

/** ¿Todas las Estaciones de la Línea están dentro de V_k? (Req 15.11) */
function lineWithinStage(line: Line, visible: Set<number>): boolean {
  return line.stations.every((id) => visible.has(id))
}

function reducer(model: EditorModel, action: EditorAction): EditorModel {
  switch (action.type) {
    case 'EDIT': {
      const result = editLines(model.state, action.edit)
      return {
        ...model,
        state: result.state,
        notice: result.notice ?? null,
      }
    }
    case 'SET_STAGE': {
      const stage = Math.max(1, Math.min(action.stage, model.state.map.stageCount))
      if (stage === model.stage) return model
      // Al bajar la Etapa mostrada, se eliminan las Líneas con alguna Estación
      // fuera de V_k (Req 15.11). Al subirla no se recuperan Líneas borradas.
      const visible = visibleIdSet(model.state.map, stage)
      const keptLines = model.state.lines.filter((l) => lineWithinStage(l, visible))
      const removedCount = model.state.lines.length - keptLines.length
      return {
        ...model,
        stage,
        state: { ...model.state, lines: keptLines },
        notice:
          removedCount > 0
            ? {
                code: 'NO_AVENUE',
                message: `Se eliminaron ${removedCount} línea(s) con estaciones fuera de la etapa ${stage}.`,
              }
            : model.notice,
      }
    }
    case 'SET_LINES': {
      // Restauración por Historial (Req 8.1, 8.2): sustituye las Líneas por el
      // snapshot dado sin recalcular Avisos ni tocar la Etapa. Si el snapshot es
      // idéntico por identidad, no cambia el estado (evita renders inútiles).
      if (model.state.lines === action.lines) return model
      return {
        ...model,
        state: { ...model.state, lines: action.lines },
        // Una restitución limpia el Aviso: el estado restaurado es válido.
        notice: null,
      }
    }
    case 'CLEAR_NOTICE':
      return model.notice === null ? model : { ...model, notice: null }
  }
}

function initModel(map: GameMap): EditorModel {
  return {
    // Modo_Evaluación: sin buses ni retiring (ver cabecera).
    state: { lines: [], map },
    // Req 15.8: al entrar en Modo_Evaluación el Board muestra la Etapa k = m.
    stage: map.stageCount,
    notice: null,
  }
}

// --- Componente ------------------------------------------------------------

export function LineEditor({
  map,
  seed = DEFAULT_EVALUATION_SEED,
  onReady,
  onEvaluate,
  hideResultPanel = false,
}: LineEditorProps): JSX.Element {
  const [model, dispatch] = useReducer(reducer, map, initModel)
  const [seedValue, setSeedValue] = useState<number>(seed)

  // Modo de interacción de trazado (Req 2.5): 'drag' (por defecto, Arrastre con
  // ratón) o 'click' (Modo_Clic accesible, clics sucesivos). Son conmutables.
  type InteractionMode = 'drag' | 'click'
  const [interactionMode, setInteractionMode] = useState<InteractionMode>('drag')

  // Herramienta de interacción con el Board/lista (solo en Modo_Clic).
  type Tool = 'trace' | 'select' | 'extend'
  const [tool, setTool] = useState<Tool>('trace')

  // Secuencia pendiente del trazo (ids en orden) mientras se traza una Línea.
  const [pending, setPending] = useState<number[]>([])

  // Línea seleccionada para extender/acortar/cerrar/borrar.
  const [selectedLineId, setSelectedLineId] = useState<number | null>(null)

  // --- Estado del Arrastre con ratón (Req 2) -----------------------------
  //
  // `drag` describe el Arrastre en curso: la Estación origen, la Línea que se
  // está construyendo/extendiendo (o null para crear una nueva) y el segmento
  // fantasma (origen → cursor) que dibuja el Board. `null` cuando no se arrastra.
  interface DragState {
    /** Estación donde empezó (o continúa) el trazo actual. */
    originStation: number
    /** Línea en construcción/extensión, o null si el siguiente soltar crea una. */
    activeLine: number | null
    /** Punto del cursor en coords del MAPA, para el trazo fantasma. */
    cursor: { x: number; y: number }
  }
  const [drag, setDrag] = useState<DragState | null>(null)
  // Id de la "Línea en construcción" del gesto de Arrastre encadenado: tras
  // crear o extender arrastrando, queda esta Línea; si el siguiente Arrastre
  // empieza en una de sus Puntas, se EXTIENDE esa MISMA Línea (Req 2.4). Se
  // reinicia (null) cuando el jugador arranca un trazo nuevo en otra Estación.
  const [buildingLineId, setBuildingLineId] = useState<number | null>(null)

  // Resultado de la última evaluación (null hasta pulsar Evaluar). Guardamos el
  // nº de Pasajeros (informativo) y la "firma" de las entradas con las que se
  // calculó (Líneas, Etapa, Semilla): un resultado solo es válido mientras esa
  // firma coincida con el estado vigente (ver `evalResult` derivado abajo). Así
  // evitamos un efecto que sincronice estado (lo desaconseja el linter).
  const [evalState, setEvalState] = useState<
    (EvalResult & {
      passengerCount: number
      signature: string
      /** Pasajeros generados en esta evaluación, para resolver el grupo seleccionado. */
      passengers: readonly Passenger[]
    })
    | null
  >(null)

  // Grupo de Pasajeros seleccionado (Req 5.3): (Estación origen, Tipo destino).
  // Al hacer clic en un Símbolo_de_Pasajero del Board o en un chip de la lista
  // de grupos, se fija este grupo; sus rutas (óptima vs. jugador) se resaltan
  // tras evaluar. `null` cuando no hay grupo seleccionado.
  const [selectedGroup, setSelectedGroup] = useState<{
    origin: number
    type: ShapeType
  } | null>(null)

  const { state, stage, notice } = model
  const lines = state.lines

  // --- Historial de Deshacer / Rehacer del estado de Líneas (Req 8) --------
  //
  // El historial es ESTADO DE UI: guarda SNAPSHOTS del arreglo de Líneas
  // (`readonly Line[]`). En Modo_Evaluación el estado editable es solo
  // `{ lines, map }` (sin `buses` ni `retiring`), por lo que capturar `lines`
  // basta para restaurar la red del jugador; no hace falta guardar `retiring`.
  // El Board vigente depende además de `stage`, pero la Etapa la controla su
  // propio input y no se deshace aquí (el alcance de Req 8 es la red de Líneas).
  const history = useLineHistory<Line[]>(lines)

  // El reducer de Líneas (`model.state.lines`) es la ÚNICA fuente de verdad del
  // render; el historial es una pila paralela de snapshots. Mantener ambos en
  // sincronía tiene dos direcciones, y la clave para no entrar en BUCLE es
  // distinguir el ORIGEN de cada cambio de `lines`:
  //   · EDICIÓN del usuario (create/extend/.../cambio de Etapa): el efecto de
  //     abajo EMPUJA el nuevo `lines` al historial.
  //   · NAVEGACIÓN del historial (Deshacer/Rehacer): `handleUndo`/`handleRedo`
  //     marcan `historyNavRef` ANTES de mover el puntero del historial; el
  //     efecto de restauración alinea `lines` con el nuevo `history.present` y
  //     el efecto de `push` se abstiene de reempujar ese estado (si no, el
  //     historial nunca avanzaría).
  // La comparación por identidad `lines === history.present` basta para evitar
  // empujes/restauraciones redundantes: el reducer crea un arreglo de Líneas
  // nuevo solo cuando algo cambió, y tras cada sincronización ambos coinciden.
  const historyNavRef = useRef(false)

  // Empuja al historial cuando `lines` cambia por una edición del usuario. Se
  // salta el `push` cuando hay un undo/redo EN CURSO (`historyNavRef`): en ese
  // render `history.present` ya cambió pero `lines` sigue siendo el viejo, así
  // que diferirían y, sin esta guarda, se empujaría el estado viejo de vuelta
  // (bucle). El efecto de restauración alineará `lines` con `history.present`.
  useEffect(() => {
    if (lines === history.present) return
    if (historyNavRef.current) return
    history.push(lines)
  }, [lines, history])

  // Restaura un snapshot de Líneas en el reducer. `SET_LINES` NO pasa por
  // `editLines` (es una restitución directa). Única vía por la que un undo/redo
  // toca `lines`.
  const restoreLines = useCallback((snapshot: Line[]) => {
    dispatch({ type: 'SET_LINES', lines: snapshot })
  }, [])

  // Deshacer (Ctrl+Z / botón): si hay pasado, lee el estado anterior del
  // historial, avanza su puntero (`undo`) y lo restaura en el reducer. No-op en
  // el límite (Req 8.1, 8.3). El estado al que se vuelve se calcula a partir de
  // `canUndo`/`present` del hook más la restauración por `SET_LINES`.
  const handleUndo = useCallback(() => {
    if (!history.canUndo) return
    historyNavRef.current = true
    history.undo()
  }, [history])

  // Rehacer (Ctrl+Y / botón): simétrico a Deshacer. No-op en el límite (8.2, 8.4).
  const handleRedo = useCallback(() => {
    if (!history.canRedo) return
    historyNavRef.current = true
    history.redo()
  }, [history])

  // Refleja en el reducer el `history.present` que resulta de un undo/redo. El
  // problema sutil: en el MISMO render de una edición del usuario, `lines` ya es
  // el nuevo arreglo pero `history.present` aún es el viejo (el `push` se aplica
  // en el efecto de arriba, visible en el render siguiente). Si este efecto
  // restaurara siempre que difieran, pisaría la edición con el estado viejo. Por
  // eso solo restaura cuando una NAVEGACIÓN del historial (Deshacer/Rehacer) lo
  // pidió, señalada por `historyNavRef`. Tras un `push`, `historyNavRef` es
  // false y este efecto no toca `lines`.
  useEffect(() => {
    if (!historyNavRef.current) return
    historyNavRef.current = false
    if (history.present !== lines) restoreLines(history.present)
  }, [history.present, lines, restoreLines])

  // Atajos de teclado (Req 8.1-8.4): Ctrl+Z → Deshacer; Ctrl+Y o Ctrl+Shift+Z →
  // Rehacer. Se IGNORAN cuando el foco está en un `input`/`textarea` (o un campo
  // editable) para no pisar el deshacer nativo del texto en Semilla/Etapa. El
  // listener vive mientras el componente (el Modo_Juego) está montado y se
  // limpia al desmontar.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey)) return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      const editable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable === true
      if (editable) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault()
        handleUndo()
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault()
        handleRedo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleUndo, handleRedo])

  // La selección efectiva se deriva de las Líneas vigentes: si la Línea
  // seleccionada desaparece (borrada o eliminada por cambio de Etapa), vuelve a
  // null sin un efecto de sincronización explícito.
  const selectedLine = lines.find((l) => l.id === selectedLineId) ?? null
  const effectiveSelectedId = selectedLine?.id ?? null

  // Eleva el estado vigente a la Task 10.3 cada vez que cambia (Req: preparado).
  useEffect(() => {
    onReady?.({ lines, map, stage, seed: seedValue })
  }, [onReady, lines, map, stage, seedValue])

  const applyEdit = useCallback((edit: LineEdit): void => {
    dispatch({ type: 'EDIT', edit })
  }, [])

  // Centro (coords del MAPA) de una Estación, para anclar el trazo fantasma.
  const stationCenter = useCallback(
    (id: number): { x: number; y: number } | null => {
      const s = map.stations.get(id)
      return s === undefined ? null : { x: s.x, y: s.y }
    },
    [map],
  )

  // Menor id de Línea no usado por las Líneas vigentes (en Modo_Evaluación no
  // hay Líneas_en_Retirada). Replica el criterio de `nextLineId` del core para
  // predecir el id de la Línea que `create` acaba de añadir y poder encadenar
  // la extensión del Arrastre sobre esa MISMA Línea.
  const predictNewLineId = useCallback((): number => {
    const used = new Set(lines.map((l) => l.id))
    let id = 0
    while (used.has(id)) id++
    return id
  }, [lines])

  // ¿La Estación `id` es una de las Puntas (extremos) de la Línea `line`?
  const isEndpoint = (line: Line, id: number): boolean => {
    const seq = line.stations
    return seq.length > 0 && (seq[0] === id || seq[seq.length - 1] === id)
  }

  // Firma de las entradas de una evaluación (Líneas, Etapa, Semilla). Si cambia
  // alguna, el resultado guardado deja de corresponder al estado vigente.
  const evalSignature = useMemo(
    () => JSON.stringify({ lines, stage, seed: seedValue }),
    [lines, stage, seedValue],
  )

  // Evaluar (Task 10.3, Req 15.5-15.7, 10.1): genera P con la Semilla fija y la
  // Etapa vigente y llama a `evaluate`. El resultado puntúa la red trazada (S*,
  // S_H, r, Estrellas) y trae un Camino_Óptimo por Pasajero para resaltarlo.
  const handleEvaluate = useCallback((): void => {
    const schedule = buildSchedule(map, stage)
    const P = generatePassengers(seedValue, map, schedule)
    const result = evaluate(P, map, stage, lines)
    setEvalState({
      ...result,
      passengerCount: P.length,
      signature: JSON.stringify({ lines, stage, seed: seedValue }),
      passengers: P,
    })
    // Eleva el resultado a GamePage para la pantalla de resultado dedicada.
    const paths: OptimalPathView[] = result.optimalPaths
      .filter((op) => op.path.length >= 2)
      .map((op) => ({ passengerId: op.passengerId, path: op.path }))
    // Estaciones_Inalcanzables y recuento de Pasajeros inalcanzables (Req 6).
    const unreachable = computeUnreachable(P, map, lines)
    onEvaluate?.({
      result,
      map,
      stage,
      lines,
      optimalPaths: paths,
      passengerCount: P.length,
      unreachableStationIds: unreachable.stationIds,
      unreachableCount: unreachable.passengerCount,
    })
  }, [map, stage, seedValue, lines, onEvaluate])

  // Resultado vigente: el guardado SOLO si su firma coincide con el estado
  // actual. Tras editar Líneas, cambiar de Etapa o de Semilla, la firma difiere
  // y el resultado desaparece hasta volver a pulsar Evaluar (derivado en
  // render, sin un efecto que sincronice estado).
  const evalResult = evalState !== null && evalState.signature === evalSignature
    ? evalState
    : null

  // Pasajeros a DIBUJAR como Símbolos_de_Pasajero en el Board (Req 5.1). Se
  // generan con la Semilla fija y la Etapa vigente, igual que en `handleEvaluate`,
  // para que los símbolos (y los grupos seleccionables) sean visibles aun antes
  // de evaluar y coincidan con lo que `evaluate` usará.
  const displayPassengers = useMemo<Passenger[]>(() => {
    const schedule = buildSchedule(map, stage)
    return generatePassengers(seedValue, map, schedule)
  }, [map, stage, seedValue])

  // Lista de grupos (origin, type) seleccionables, derivada de los Pasajeros a
  // dibujar. Reusa `waitingSymbols` (misma agrupación que el Board) para ofrecer
  // un chip por grupo (Req 5.3).
  const groups = useMemo(() => waitingSymbols(displayPassengers), [displayPassengers])

  // Estaciones_Inalcanzables de la última evaluación (Req 6.1, 6.2, 6.4). Se
  // derivan de los Pasajeros evaluados (`evalResult.passengers`) con el helper
  // puro `computeUnreachable`. `null` mientras no haya una evaluación vigente,
  // de modo que no se resalta nada antes de evaluar ni tras editar la red.
  const unreachable = useMemo(() => {
    if (evalResult === null) return null
    return computeUnreachable(evalResult.passengers, map, lines)
  }, [evalResult, map, lines])

  // Caminos_Óptimos de la última evaluación para resaltarlos en el Board. Solo
  // se pasan los que tienen un camino no vacío (un camino vacío no se dibuja).
  const optimalPaths = useMemo<OptimalPathView[]>(() => {
    if (evalResult === null) return []
    return evalResult.optimalPaths
      .filter((op) => op.path.length >= 2)
      .map((op) => ({ passengerId: op.passengerId, path: op.path }))
  }, [evalResult])

  // Ruta_Óptima a resaltar del GRUPO seleccionado (Req 5.4). Como los Pasajeros
  // de un mismo (origin, type) comparten Camino_Óptimo, basta tomar el de un
  // Pasajero cualquiera de ese grupo en el resultado de la evaluación. `null`
  // si no hay evaluación, no hay grupo, o el grupo no tiene camino en V_k.
  const selectedOptimalPaths = useMemo<OptimalPathView[]>(() => {
    if (evalResult === null || selectedGroup === null) return []
    // Pasajeros de ese (origin, type) en la evaluación vigente.
    const ids = new Set(
      evalResult.passengers
        .filter((p) => p.origin === selectedGroup.origin && p.type === selectedGroup.type)
        .map((p) => p.id),
    )
    const op = evalResult.optimalPaths.find((o) => ids.has(o.passengerId) && o.path.length >= 2)
    if (op === undefined) return []
    return [{ passengerId: op.passengerId, path: op.path }]
  }, [evalResult, selectedGroup])

  // Caminos_Óptimos que recibe el Board: si hay un grupo seleccionado, SOLO el
  // suyo (Req 5.4, para centrar la atención en ese viaje); si no, todos los de
  // la evaluación (comportamiento previo). Así, al seleccionar un grupo, la
  // Ruta_Óptima resaltada es exactamente la del grupo, comparable con su
  // Ruta_Jugador.
  const boardOptimalPaths = useMemo<OptimalPathView[]>(
    () => (selectedGroup !== null ? selectedOptimalPaths : optimalPaths),
    [selectedGroup, selectedOptimalPaths, optimalPaths],
  )

  // Ruta_Jugador del GRUPO seleccionado (Req 5.5): camino en la red del jugador
  // (H) proyectado a ids de Estación. `null` si el Tipo destino es inalcanzable
  // en la red del jugador (Req 5.7) o no hay grupo. Solo tiene sentido tras
  // evaluar (hay resultado y una red trazada que puntuar).
  const playerPath = useMemo<number[] | null>(() => {
    if (evalResult === null || selectedGroup === null) return null
    return playerPathToType(lines, map, selectedGroup.origin, selectedGroup.type)
  }, [evalResult, selectedGroup, lines, map])

  // ¿El grupo seleccionado quedó SIN Ruta_Jugador? (Req 5.7). Solo cuando hay un
  // grupo seleccionado y una evaluación vigente (si no, no se muestra el aviso).
  const selectedGroupUnreachable =
    evalResult !== null && selectedGroup !== null && playerPath === null

  // Formatea un número para mostrarlo: ∞ si no es finito, con 3 decimales si no.
  const fmt = (x: number): string => (Number.isFinite(x) ? x.toFixed(3) : '∞')

  // --- Handlers del Arrastre con ratón (Req 2.1-2.4, 2.7) ----------------

  // pointerdown sobre una Estación: inicia el Arrastre (solo ratón, Req 2.7).
  // Si hay una Línea seleccionada y la Estación es una de sus Puntas, el
  // Arrastre extenderá esa Línea; si no, iniciará una Línea nueva.
  const handleStationPointerDown = (id: number, e: ReactPointerEvent): void => {
    if (interactionMode !== 'drag' || e.pointerType !== 'mouse') return
    const center = stationCenter(id)
    if (center === null) return
    // La Estación es Punta de una Línea que se puede extender arrastrando si:
    //  (a) hay una Línea seleccionada y `id` es una de sus Puntas, o
    //  (b) es la "Línea en construcción" del encadenado y `id` es su Punta.
    const building = buildingLineId !== null ? lines.find((l) => l.id === buildingLineId) : undefined
    let activeLine: number | null = null
    if (selectedLine !== null && isEndpoint(selectedLine, id)) {
      activeLine = selectedLine.id
    } else if (building !== undefined && isEndpoint(building, id)) {
      activeLine = building.id
    }
    setDrag({ originStation: id, activeLine, cursor: center })
  }

  // pointermove sobre el lienzo: mueve el extremo del trazo fantasma al cursor
  // (coords del MAPA que ya convierte el Board), origen → cursor (Req 2.2).
  const handleBoardPointerMove = (p: { x: number; y: number }): void => {
    if (drag === null) return
    setDrag({ ...drag, cursor: p })
  }

  // pointerup sobre el lienzo: aplica el Trazado o cancela (Req 2.1, 2.3, 2.4).
  const handleBoardPointerUp = (hit: { stationId: number | null }): void => {
    if (drag === null) return
    const dest = hit.stationId
    // Cancela si se suelta fuera de una Estación o sobre la misma origen (Req 2.3).
    if (dest === null || dest === drag.originStation) {
      setDrag(null)
      return
    }
    if (drag.activeLine === null) {
      // Sin Línea activa: crear la Línea con el par origen→destino (Req 2.1).
      const newId = predictNewLineId()
      applyEdit({ type: 'create', stations: [drag.originStation, dest] })
      // Encadenado (Req 2.4): la Línea recién creada queda como "Línea en
      // construcción", de modo que un Arrastre posterior desde su Punta la
      // extienda en vez de crear otra.
      setBuildingLineId(newId)
    } else {
      // Con Línea activa: extender esa MISMA Línea hacia el destino (Req 2.4).
      applyEdit({ type: 'extend', line: drag.activeLine, station: dest })
      setBuildingLineId(drag.activeLine)
    }
    // El gesto de Arrastre termina al soltar; el fantasma se limpia.
    setDrag(null)
  }

  // Segmento fantasma a pasar al Board: del centro de la Estación origen al
  // cursor (Req 2.2). `null` cuando no hay Arrastre o la Estación no existe.
  const ghostSegment = useMemo(() => {
    if (drag === null) return null
    const from = map.stations.get(drag.originStation)
    if (from === undefined) return null
    return { from: { x: from.x, y: from.y }, to: drag.cursor }
  }, [drag, map])

  // Clic en una Estación (Modo_Clic, Req 2.5): según la herramienta, traza o
  // extiende. El clic sigue disponible SIEMPRE como alternativa accesible al
  // Arrastre; mientras hay un Arrastre en curso se ignora para no mezclar
  // ambas interacciones en el mismo gesto.
  const handleStationClick = (id: number): void => {
    if (drag !== null) return
    if (tool === 'trace') {
      // Evita repetir inmediatamente la misma Estación consecutiva.
      setPending((prev) => (prev[prev.length - 1] === id ? prev : [...prev, id]))
      return
    }
    if (tool === 'extend' && effectiveSelectedId !== null) {
      applyEdit({ type: 'extend', line: effectiveSelectedId, station: id })
      return
    }
    // En "Seleccionar" un clic en Estación no hace nada (se selecciona la Línea
    // desde la lista); mantenemos el comportamiento simple y predecible.
  }

  const handleCreate = (): void => {
    if (pending.length < 2) return
    applyEdit({ type: 'create', stations: pending })
    setPending([])
  }

  const handleClearPending = (): void => setPending([])

  const handleUndoPending = (): void => setPending((prev) => prev.slice(0, -1))

  const handleShorten = (end: 'head' | 'tail'): void => {
    if (effectiveSelectedId === null) return
    applyEdit({ type: 'shorten', line: effectiveSelectedId, end })
  }

  const handleClose = (): void => {
    if (effectiveSelectedId === null) return
    applyEdit({ type: 'close', line: effectiveSelectedId })
  }

  const handleDelete = (): void => {
    if (effectiveSelectedId === null) return
    applyEdit({ type: 'delete', line: effectiveSelectedId })
    setSelectedLineId(null)
  }

  // --- Edición interior de la Línea seleccionada (Task 11.4, Req 11.3, 11.4) ---
  //
  // Interacción elegida (la más simple y testeable, por clics, sin drag):
  //   · QUITAR: cada Estación INTERIOR (ni cabeza ni cola) de la Línea
  //     seleccionada muestra un botón "quitar" (data-remove-at con su índice)
  //     que dispara `removeAt`. Las Puntas no lo tienen (para eso, "Acortar").
  //   · INSERTAR: se elige la Estación a insertar en un selector
  //     (data-insert-station, poblado con V_k), y luego se pulsa "insertar aquí"
  //     en el HUECO entre dos Estaciones consecutivas (data-insert-at con el
  //     índice interior). Dispara `insert { line, index, station }`.
  //   · REORDENAR (move): botones "subir"/"bajar" (data-move-up / data-move-down)
  //     por Estación, que mueven esa Estación una posición dentro de la Línea.
  //
  // Todo delega en `editLines` (puro); el Aviso que devuelva se muestra en el
  // banner `data-notice` existente conservando el estado previo, y cada cambio
  // de `lines` entra al Historial igual que las demás ediciones.

  // Estación a insertar (id) seleccionada en el selector. Por defecto, la
  // primera Estación visible en V_k que no se repita innecesariamente.
  const [insertStationId, setInsertStationId] = useState<number | null>(null)

  // Estaciones visibles en V_k, candidatas para insertar (Req 15.11 limita las
  // Líneas a V_k; ofrecer solo estas evita crear Líneas fuera de la Etapa).
  const insertCandidates = useMemo(() => map.visibleAt(stage), [map, stage])

  // Id efectivo a insertar: el elegido si sigue siendo candidato, o el primero.
  const effectiveInsertId = useMemo(() => {
    const ids = insertCandidates.map((s) => s.id)
    if (insertStationId !== null && ids.includes(insertStationId)) return insertStationId
    return ids[0] ?? null
  }, [insertCandidates, insertStationId])

  const handleRemoveAt = (index: number): void => {
    if (effectiveSelectedId === null) return
    applyEdit({ type: 'removeAt', line: effectiveSelectedId, index })
  }

  const handleInsertAt = (index: number): void => {
    if (effectiveSelectedId === null || effectiveInsertId === null) return
    applyEdit({ type: 'insert', line: effectiveSelectedId, index, station: effectiveInsertId })
  }

  const handleMove = (from: number, to: number): void => {
    if (effectiveSelectedId === null) return
    applyEdit({ type: 'move', line: effectiveSelectedId, from, to })
  }

  return (
    <section
      aria-label="Editor de líneas"
      data-line-editor="true"
      data-stage={stage}
      data-seed={seedValue}
      data-line-count={lines.length}
      className="tg-play"
    >
      {/* Barra superior fina: parámetros y acciones principales. */}
      <div className="tg-play-bar" aria-label="Parámetros de evaluación">
        <label className="tg-inline-field">
          Semilla
          <input
            type="number"
            aria-label="Semilla de evaluación"
            data-seed-input
            value={seedValue}
            onChange={(e) => setSeedValue(Number(e.target.value) || 0)}
          />
        </label>
        <label className="tg-inline-field">
          Etapa
          <input
            type="number"
            min={1}
            max={map.stageCount}
            aria-label="Etapa mostrada"
            data-stage-input
            value={stage}
            onChange={(e) =>
              dispatch({ type: 'SET_STAGE', stage: Number(e.target.value) || 1 })
            }
          />
          <span className="tg-dim">/ {map.stageCount}</span>
        </label>

        <span className="tg-sep" />

        {/* Conmutador de modo de trazado (Req 2.5): Arrastre (ratón) o Clic. */}
        <span
          className="tg-mode-switch"
          role="group"
          aria-label="Modo de trazado"
          data-interaction-mode={interactionMode}
        >
          <button
            type="button"
            className="tg-chip"
            data-mode-drag
            aria-pressed={interactionMode === 'drag'}
            onClick={() => {
              setInteractionMode('drag')
              setPending([])
            }}
          >
            Arrastre
          </button>
          <button
            type="button"
            className="tg-chip"
            data-mode-click
            aria-pressed={interactionMode === 'click'}
            onClick={() => {
              setInteractionMode('click')
              setDrag(null)
            }}
          >
            Clic
          </button>
        </span>

        {/* Controles del trazo en curso. */}
        <button
          type="button"
          className="tg-btn tg-btn--primary"
          data-create-line
          disabled={pending.length < 2}
          onClick={handleCreate}
        >
          Crear línea
          {pending.length > 0 ? <span className="tg-dim"> ({pending.length})</span> : null}
        </button>
        <button
          type="button"
          className="tg-btn"
          aria-label="Quitar última estación del trazo"
          onClick={handleUndoPending}
          disabled={pending.length === 0}
        >
          Deshacer
        </button>
        <button type="button" className="tg-btn" onClick={handleClearPending} disabled={pending.length === 0}>
          Limpiar
        </button>

        <span className="tg-sep" />

        {/* Deshacer / Rehacer del estado de Líneas (Req 8). Equivalentes a los
            atajos Ctrl+Z / Ctrl+Y; visibles y deshabilitados según el historial
            para que la función sea demostrable sin teclado. */}
        <span
          className="tg-history"
          role="group"
          aria-label="Historial de líneas"
          data-line-history
        >
          <button
            type="button"
            className="tg-btn"
            data-undo
            aria-label="Deshacer edición de líneas"
            title="Deshacer (Ctrl+Z)"
            disabled={!history.canUndo}
            onClick={handleUndo}
          >
            ↶ Deshacer
          </button>
          <button
            type="button"
            className="tg-btn"
            data-redo
            aria-label="Rehacer edición de líneas"
            title="Rehacer (Ctrl+Y)"
            disabled={!history.canRedo}
            onClick={handleRedo}
          >
            ↷ Rehacer
          </button>
        </span>

        <span className="tg-sep" />

        <span className="tg-dim">Líneas {lines.length}/{MAX_LINES}</span>
        <button type="button" className="tg-btn tg-btn--primary" data-evaluate onClick={handleEvaluate}>
          Evaluar
        </button>
      </div>

      {/* Aviso del Line_Edit_Module (Req 15.16). */}
      {notice !== null && (
        <div
          role="alert"
          aria-live="assertive"
          data-notice
          data-notice-code={notice.code}
          className="tg-play-notice"
        >
          {notice.message}
          <button
            type="button"
            className="tg-btn tg-btn--ghost"
            onClick={() => dispatch({ type: 'CLEAR_NOTICE' })}
            aria-label="Descartar aviso"
          >
            ✕
          </button>
        </div>
      )}

      {/* Mapa a pantalla completa: se traza haciendo clic en las estaciones. */}
      <div className="tg-play-map">
        <Board
          map={map}
          stage={stage}
          lines={lines}
          passengers={displayPassengers}
          optimalPaths={boardOptimalPaths}
          playerPath={selectedGroupUnreachable ? null : playerPath}
          onStationClick={handleStationClick}
          highlightStationIds={pending}
          unreachableStationIds={unreachable?.stationIds ?? []}
          onStationPointerDown={
            interactionMode === 'drag' ? handleStationPointerDown : undefined
          }
          onBoardPointerMove={
            interactionMode === 'drag' ? handleBoardPointerMove : undefined
          }
          onBoardPointerUp={
            interactionMode === 'drag' ? handleBoardPointerUp : undefined
          }
          ghostSegment={ghostSegment}
        />
        {/* Leyenda de tipos de estación (Req 4): tarjeta discreta y colapsable
            anclada en la esquina superior izquierda del mapa, sin taparlo. */}
        <Legend className="tg-legend--overlay" />
        {/* Pista de interacción flotante. */}
        <div className="tg-play-hint" data-pending-path>
          {interactionMode === 'drag'
            ? drag !== null
              ? `Arrastrando desde #${drag.originStation}: suelta sobre otra estación para ${drag.activeLine === null ? 'crear' : 'extender'} la línea.`
              : 'Mantén pulsado el ratón sobre una estación y arrastra hasta otra para trazar.'
            : tool === 'extend' && selectedLine !== null
              ? `Extendiendo la línea #${selectedLine.id}: haz clic en una estación.`
              : pending.length === 0
                ? 'Haz clic en estaciones para trazar una línea; luego pulsa "Crear línea".'
                : `Trazo: ${pending.map((id) => `#${id}`).join(' → ')}`}
        </div>
      </div>

      {/* Tira inferior de líneas (chips de color) para seleccionar y editar. */}
      <div className="tg-play-lines" aria-label="Líneas trazadas">
        {lines.length === 0 ? (
          <span className="tg-dim">Aún no hay líneas.</span>
        ) : (
          lines.map((line) => (
            <button
              key={`line-${line.id}`}
              type="button"
              className="tg-line-chip"
              data-line-item={line.id}
              data-select-line={line.id}
              aria-pressed={line.id === effectiveSelectedId}
              onClick={() => setSelectedLineId(line.id)}
            >
              <span
                aria-hidden="true"
                data-line-color
                className="tg-swatch"
                style={{ backgroundColor: line.color }}
              />
              Línea #{line.id} ({line.stations.length}
              {line.closed ? ', ciclo' : ''})
            </button>
          ))
        )}

        {selectedLine !== null && (
          <span className="tg-line-actions" data-selected-line={selectedLine.id}>
            <button
              type="button"
              className="tg-chip"
              aria-pressed={tool === 'extend'}
              onClick={() => setTool((t) => (t === 'extend' ? 'trace' : 'extend'))}
            >
              {tool === 'extend' ? 'Extendiendo…' : 'Extender'}
            </button>
            <button type="button" className="tg-chip" data-shorten-head onClick={() => handleShorten('head')}>
              Acortar inicio
            </button>
            <button type="button" className="tg-chip" data-shorten-tail onClick={() => handleShorten('tail')}>
              Acortar fin
            </button>
            <button type="button" className="tg-chip" data-close-line onClick={handleClose}>
              Cerrar ciclo
            </button>
            <button type="button" className="tg-chip" data-delete-line onClick={handleDelete}>
              Borrar
            </button>
          </span>
        )}
      </div>

      {/* Edición interior de la Línea seleccionada (Task 11.4, Req 11.3, 11.4).
          Lista las Estaciones de la Línea en orden con huecos intercalados:
          · HUECO (entre dos Estaciones consecutivas): botón "insertar aquí"
            (data-insert-at) que mete la Estación elegida en el selector.
          · ESTACIÓN interior: botón "quitar" (data-remove-at); las Puntas no lo
            tienen. "subir"/"bajar" (data-move-up/down) reordenan la Estación.
          Todo delega en `editLines` y el Aviso resultante usa el banner de
          arriba, conservando el estado previo. */}
      {selectedLine !== null && (
        <div
          className="tg-line-inner"
          aria-label={`Editar interior de la línea ${selectedLine.id}`}
          data-line-inner={selectedLine.id}
        >
          <label className="tg-inline-field">
            Estación a insertar
            <select
              aria-label="Estación a insertar"
              data-insert-station
              value={effectiveInsertId ?? ''}
              onChange={(e) => setInsertStationId(Number(e.target.value))}
            >
              {insertCandidates.map((s) => (
                <option key={`ins-opt-${s.id}`} value={s.id}>
                  #{s.id} ({s.type})
                </option>
              ))}
            </select>
          </label>

          <ol className="tg-line-seq" data-line-seq={selectedLine.id}>
            {selectedLine.stations.map((stationId, i) => {
              // Una Estación es interior si no es cabeza (0) ni cola (n-1).
              const isInterior = i > 0 && i < selectedLine.stations.length - 1
              return (
                <li key={`seq-${selectedLine.id}-${i}`} className="tg-line-seq-item">
                  {/* Hueco de inserción ANTES de esta Estación (posición interior
                      i): solo entre dos Estaciones consecutivas (0 < i < n). */}
                  {i > 0 && (
                    <button
                      type="button"
                      className="tg-chip tg-chip--gap"
                      data-insert-at={i}
                      aria-label={`Insertar estación en la posición ${i} de la línea ${selectedLine.id}`}
                      disabled={effectiveInsertId === null}
                      onClick={() => handleInsertAt(i)}
                    >
                      + insertar aquí
                    </button>
                  )}
                  <span className="tg-seq-station" data-seq-station={stationId}>
                    #{stationId}
                    <button
                      type="button"
                      className="tg-chip tg-chip--mini"
                      data-move-up={i}
                      aria-label={`Subir la estación ${stationId} de la línea ${selectedLine.id}`}
                      disabled={i === 0}
                      onClick={() => handleMove(i, i - 1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="tg-chip tg-chip--mini"
                      data-move-down={i}
                      aria-label={`Bajar la estación ${stationId} de la línea ${selectedLine.id}`}
                      disabled={i === selectedLine.stations.length - 1}
                      onClick={() => handleMove(i, i + 1)}
                    >
                      ↓
                    </button>
                    {isInterior && (
                      <button
                        type="button"
                        className="tg-chip tg-chip--mini"
                        data-remove-at={i}
                        aria-label={`Quitar la estación ${stationId} de la línea ${selectedLine.id}`}
                        onClick={() => handleRemoveAt(i)}
                      >
                        quitar
                      </button>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
      )}

      {/* Selección de grupo de Pasajeros (Req 5.3): un chip por (origen, Tipo).
          Al elegir uno se resaltan su Ruta_Óptima y su Ruta_Jugador en el Board
          (tras evaluar). Reusa la agrupación `waitingSymbols` del Board. */}
      {evalResult !== null && (
      <div className="tg-play-groups" aria-label="Grupos de pasajeros" data-passenger-groups>
        <span className="tg-dim">Elige un viaje para ver su ruta:</span>
        {groups.length === 0 ? (
          <span className="tg-dim">No hay pasajeros en esta etapa.</span>
        ) : (
          groups.map((g) => {
            const selected =
              selectedGroup !== null &&
              selectedGroup.origin === g.origin &&
              selectedGroup.type === g.type
            return (
              <button
                key={`group-${g.origin}-${g.type}`}
                type="button"
                className="tg-chip"
                data-group-item
                data-group-origin={g.origin}
                data-group-type={g.type}
                aria-pressed={selected}
                onClick={() =>
                  setSelectedGroup(
                    selected ? null : { origin: g.origin, type: g.type },
                  )
                }
              >
                #{g.origin} → {g.type}
                {g.count > 1 ? <span className="tg-dim"> ×{g.count}</span> : null}
              </button>
            )
          })
        )}
      </div>
      )}

      {/* Aviso: el grupo seleccionado no tiene Ruta_Jugador (Req 5.7). */}
      {selectedGroupUnreachable && (
        <p
          className="tg-play-no-route"
          data-no-player-route
          role="status"
          aria-live="polite"
        >
          Tu red no conecta este viaje: el grupo seleccionado no tiene ruta en tu red.
        </p>
      )}

      {/* Panel de resultado interno (se oculta cuando lo muestra GamePage). */}
      {!hideResultPanel && evalResult !== null && (
        <section
          aria-label="Resultado de la evaluación"
          data-eval-result
          data-stars={evalResult.stars}
          className="tg-play-result"
        >
          <p data-stars-display aria-label={`${evalResult.stars} de 3 estrellas`}>
            {'★'.repeat(evalResult.stars)}
            {'☆'.repeat(3 - evalResult.stars)}
          </p>
          <span data-sstar>S* {fmt(evalResult.sStar)}</span>
          <span data-sh>S_H {fmt(evalResult.sH)}</span>
          <span data-r>r {fmt(evalResult.r)}</span>
          <span><span data-passenger-count>{evalResult.passengerCount}</span> pasajeros</span>
          <span><span data-delivered>{evalResult.delivered}</span> entregados</span>
          <span>
            <span data-unreachable-count>{unreachable?.passengerCount ?? 0}</span> inalcanzables
          </span>
        </section>
      )}
    </section>
  )
}

export default LineEditor