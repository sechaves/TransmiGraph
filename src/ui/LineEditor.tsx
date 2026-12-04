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
// INTERACCIÓN (simple y testeable; clics, sin drag):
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

import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import type { JSX } from 'react'
import type { GameMap } from '../core/map'
import type { Line } from '../core/expanded'
import {
  editLines,
  MAX_LINES,
  type EditableState,
  type LineEdit,
  type Notice,
} from '../core/lines'
import { buildSchedule, generatePassengers } from '../core/passengers'
import { evaluate, type EvalResult } from '../core/evaluate'
import { Board, type OptimalPathView } from './Board'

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

  // Herramienta de interacción con el Board/lista.
  type Tool = 'trace' | 'select' | 'extend'
  const [tool, setTool] = useState<Tool>('trace')

  // Secuencia pendiente del trazo (ids en orden) mientras se traza una Línea.
  const [pending, setPending] = useState<number[]>([])

  // Línea seleccionada para extender/acortar/cerrar/borrar.
  const [selectedLineId, setSelectedLineId] = useState<number | null>(null)

  // Resultado de la última evaluación (null hasta pulsar Evaluar). Guardamos el
  // nº de Pasajeros (informativo) y la "firma" de las entradas con las que se
  // calculó (Líneas, Etapa, Semilla): un resultado solo es válido mientras esa
  // firma coincida con el estado vigente (ver `evalResult` derivado abajo). Así
  // evitamos un efecto que sincronice estado (lo desaconseja el linter).
  const [evalState, setEvalState] = useState<
    (EvalResult & { passengerCount: number; signature: string }) | null
  >(null)

  const { state, stage, notice } = model
  const lines = state.lines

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
    })
    // Eleva el resultado a GamePage para la pantalla de resultado dedicada.
    const paths: OptimalPathView[] = result.optimalPaths
      .filter((op) => op.path.length >= 2)
      .map((op) => ({ passengerId: op.passengerId, path: op.path }))
    onEvaluate?.({
      result,
      map,
      stage,
      lines,
      optimalPaths: paths,
      passengerCount: P.length,
    })
  }, [map, stage, seedValue, lines, onEvaluate])

  // Resultado vigente: el guardado SOLO si su firma coincide con el estado
  // actual. Tras editar Líneas, cambiar de Etapa o de Semilla, la firma difiere
  // y el resultado desaparece hasta volver a pulsar Evaluar (derivado en
  // render, sin un efecto que sincronice estado).
  const evalResult = evalState !== null && evalState.signature === evalSignature
    ? evalState
    : null

  // Caminos_Óptimos de la última evaluación para resaltarlos en el Board. Solo
  // se pasan los que tienen un camino no vacío (un camino vacío no se dibuja).
  const optimalPaths = useMemo<OptimalPathView[]>(() => {
    if (evalResult === null) return []
    return evalResult.optimalPaths
      .filter((op) => op.path.length >= 2)
      .map((op) => ({ passengerId: op.passengerId, path: op.path }))
  }, [evalResult])

  // Formatea un número para mostrarlo: ∞ si no es finito, con 3 decimales si no.
  const fmt = (x: number): string => (Number.isFinite(x) ? x.toFixed(3) : '∞')

  // Clic en una Estación: según la herramienta, traza o extiende.
  const handleStationClick = (id: number): void => {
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
        <button type="button" className="tg-btn" onClick={handleUndoPending} disabled={pending.length === 0}>
          Deshacer
        </button>
        <button type="button" className="tg-btn" onClick={handleClearPending} disabled={pending.length === 0}>
          Limpiar
        </button>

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
          optimalPaths={optimalPaths}
          onStationClick={handleStationClick}
          highlightStationIds={pending}
        />
        {/* Pista de interacción flotante. */}
        <div className="tg-play-hint" data-pending-path>
          {tool === 'extend' && selectedLine !== null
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
        </section>
      )}
    </section>
  )
}

export default LineEditor