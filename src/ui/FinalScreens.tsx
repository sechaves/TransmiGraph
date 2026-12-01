// ui/FinalScreens.tsx — Pantallas_Finales de victoria y derrota (Req 18.4-18.8).
//
// Las Pantallas_Finales son PURAS de presentación: reciben el `EvalResult` ya
// calculado por `evaluate` (Task 12.2 lo invoca una sola vez al declarar el
// fin de partida, Req 18.3) y lo muestran. No simulan ni evalúan.
//
//   - VictoryScreen (Req 18.4, 18.5): encabezado "¡Victoria!", las Estrellas
//     según `result.stars` (★ llenas/vacías), S*, S_H, r y los Entregados.
//   - DefeatScreen (Req 18.6, 18.7, 18.8): encabezado "Derrota", SIEMPRE 0★
//     (por regla de UI, sin importar `result.stars`), los Caminos_Óptimos
//     dibujados sobre G[V_k] en el Board (map, stage, lines, optimalPaths),
//     S_H frente a S*, y los Entregados.
//   - FinalScreen: elige una u otra según `outcome`.
//
// Ambas ofrecen los botones de "misma Semilla" y "otra Semilla" (Req 18.7,
// 18.8) que delegan en los callbacks `onReplaySameSeed` / `onReplayNewSeed`.
//
// Los valores no finitos (r o S_H = ∞ cuando algún d_H = ∞, Req 10.8) se
// muestran como "∞". El resto de los números con su valor; `r` con 3 decimales.

import type { JSX } from 'react'
import type { EvalResult } from '../core/evaluate'
import type { GameMap } from '../core/map'
import type { Line } from '../core/expanded'
import { Board } from './Board'

/** Máximo de Estrellas que se dibujan (★★★). */
const MAX_STARS = 3

export interface FinalScreenProps {
  /** Resultado de la partida: victoria o derrota (Req 18.4, 18.5). */
  outcome: 'win' | 'lose'
  /** Resultado de `evaluate` para la partida (Req 18.3). */
  result: EvalResult
  /** Mapa ya validado por `loadMap` (para dibujar los Caminos_Óptimos). */
  map: GameMap
  /** Etapa k vigente al declarar el fin de partida (Req 18.5). */
  stage: number
  /** Líneas del jugador, para dibujarlas bajo los Caminos_Óptimos. */
  lines: readonly Line[]
  /** Reinicia la partida con la MISMA Semilla (Req 18.8). */
  onReplaySameSeed: () => void
  /** Reinicia la partida con OTRA Semilla (Req 18.7). */
  onReplayNewSeed: () => void
}

/** Formatea un número posiblemente infinito: "∞" si no es finito. */
function formatNumber(value: number, fractionDigits = 0): string {
  if (!Number.isFinite(value)) return '∞'
  return value.toFixed(fractionDigits)
}

/**
 * Dibuja `MAX_STARS` estrellas, las primeras `filled` llenas (★) y el resto
 * vacías (☆). Expone `data-stars` con la cantidad de Estrellas llenas para las
 * pruebas y la accesibilidad.
 */
function Stars({ filled }: { filled: number }): JSX.Element {
  // Acota al rango [0, MAX_STARS] por robustez.
  const n = Math.max(0, Math.min(MAX_STARS, filled))
  const glyphs: string[] = []
  for (let i = 0; i < MAX_STARS; i++) glyphs.push(i < n ? '★' : '☆')
  return (
    <div
      className="final-stars"
      data-stars={n}
      role="img"
      aria-label={`${n} de ${MAX_STARS} estrellas`}
    >
      <span aria-hidden="true">{glyphs.join(' ')}</span>
    </div>
  )
}

/** Fila etiqueta/valor con un `data-*` para las pruebas. */
function Metric({
  label,
  value,
  dataAttr,
}: {
  label: string
  value: string
  dataAttr: string
}): JSX.Element {
  return (
    <div className="final-metric">
      <span className="final-metric-label">{label}</span>
      <span className="final-metric-value" {...{ [dataAttr]: value }}>
        {value}
      </span>
    </div>
  )
}

/** Botones de reinicio compartidos por ambas pantallas (Req 18.7, 18.8). */
function ReplayButtons({
  onReplaySameSeed,
  onReplayNewSeed,
}: Pick<FinalScreenProps, 'onReplaySameSeed' | 'onReplayNewSeed'>): JSX.Element {
  return (
    <div className="final-actions">
      <button type="button" data-replay-same onClick={onReplaySameSeed}>
        Jugar con la misma semilla
      </button>
      <button type="button" data-replay-new onClick={onReplayNewSeed}>
        Jugar con otra semilla
      </button>
    </div>
  )
}

/**
 * Pantalla de VICTORIA (Req 18.4, 18.5): Estrellas reales, S*, S_H, r y
 * Entregados. No dibuja el Board (los Caminos_Óptimos son propios de la
 * derrota, Req 18.5).
 */
export function VictoryScreen(props: FinalScreenProps): JSX.Element {
  const { result, onReplaySameSeed, onReplayNewSeed } = props
  return (
    <section className="final-screen final-victory" data-outcome="win">
      <h1 className="final-title">¡Victoria!</h1>

      <Stars filled={result.stars} />

      <div className="final-metrics">
        <Metric label="S*" value={formatNumber(result.sStar)} dataAttr="data-sstar" />
        <Metric label="S_H" value={formatNumber(result.sH)} dataAttr="data-sh" />
        <Metric label="r" value={formatNumber(result.r, 3)} dataAttr="data-r" />
        <Metric
          label="Entregados"
          value={formatNumber(result.delivered)}
          dataAttr="data-delivered"
        />
      </div>

      <ReplayButtons
        onReplaySameSeed={onReplaySameSeed}
        onReplayNewSeed={onReplayNewSeed}
      />
    </section>
  )
}

/**
 * Pantalla de DERROTA (Req 18.6, 18.7, 18.8): SIEMPRE 0★ (regla de UI, sin
 * importar `result.stars`), los Caminos_Óptimos sobre G[V_k] en el Board, S_H
 * frente a S* y los Entregados.
 */
export function DefeatScreen(props: FinalScreenProps): JSX.Element {
  const { result, map, stage, lines, onReplaySameSeed, onReplayNewSeed } = props
  // Caminos_Óptimos para el Board: id de Pasajero + secuencia de Estaciones.
  const optimalPaths = result.optimalPaths.map((op) => ({
    passengerId: op.passengerId,
    path: op.path,
  }))
  return (
    <section className="final-screen final-defeat" data-outcome="lose">
      <h1 className="final-title">Derrota</h1>

      {/* En derrota las Estrellas son 0 por regla de UI (Req 18.5). */}
      <Stars filled={0} />

      {/* Caminos_Óptimos sobre G[V_k] de las Estaciones reveladas (Req 18.5). */}
      <div className="final-board">
        <Board
          map={map}
          stage={stage}
          lines={lines}
          optimalPaths={optimalPaths}
          ariaLabel="Caminos óptimos sobre la red revelada"
        />
      </div>

      <div className="final-metrics">
        <Metric label="S_H" value={formatNumber(result.sH)} dataAttr="data-sh" />
        <Metric label="S*" value={formatNumber(result.sStar)} dataAttr="data-sstar" />
        <Metric
          label="Entregados"
          value={formatNumber(result.delivered)}
          dataAttr="data-delivered"
        />
      </div>

      <ReplayButtons
        onReplaySameSeed={onReplaySameSeed}
        onReplayNewSeed={onReplayNewSeed}
      />
    </section>
  )
}

/**
 * Pantalla final que elige entre victoria y derrota según `outcome`
 * (Req 18.4, 18.5).
 */
export function FinalScreen(props: FinalScreenProps): JSX.Element {
  return props.outcome === 'win' ? (
    <VictoryScreen {...props} />
  ) : (
    <DefeatScreen {...props} />
  )
}

export default FinalScreen
