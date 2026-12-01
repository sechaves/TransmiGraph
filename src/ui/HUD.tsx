// ui/HUD.tsx — HUD del Modo_Partida (Req 18.1, 18.2, 18.9, Task 13.1).
//
// El HUD es la interfaz visible DURANTE la partida. Es PRESENTACIONAL: no
// contiene lógica de juego (toda la mecánica vive en el Core puro,
// `core/sim/step.ts`); solo lee el `GameState` vigente y lo muestra. La UI del
// juego (bucle `useGameLoop`) le pasa el estado en cada frame.
//
// QUÉ MUESTRA (Req 18.1):
//   - Reloj de Tiempo_de_Juego (`state.time`) formateado mm:ss, con el tiempo
//     restante hasta la Duración_de_Partida (GAME_DURATION = 390 s).
//   - Líneas restantes de 12: `MAX_LINES - (lines.length + retiring.length)`.
//     Las Líneas_en_Retirada CUENTAN como usadas (ocupan cupo hasta que sus
//     Buses lleguen a la siguiente Estación, Req 16.28, 18.1).
//   - Contadores de espera: por cada Pasajero 'waiting', su ω; se resalta el
//     MÁXIMO ω (el que amenaza la derrota, ω > WAIT_LIMIT = 60 s, Req 17.4) y se
//     lista cada espera individual.
//   - Avisos de `editLines` (`state.lastNotices`) en un área `role="status"`.
//
// QUÉ OCULTA SIEMPRE EN PARTIDA (Req 18.2):
//   - NO muestra S*, S_H, la razón r ni las Estrellas. El HUD NI SIQUIERA recibe
//     esos valores: `HUDProps` solo expone `state: GameState`, y la puntuación
//     (`state.result`) solo existe cuando la partida termina y la consumen las
//     pantallas finales (Task 13.2/13.3, `ui/FinalScreens.tsx`). Durante la
//     partida la puntuación permanece oculta a propósito.

import type { JSX } from 'react'
import { GAME_DURATION, WAIT_LIMIT, type GameState } from '../core/sim/step'
import { MAX_LINES } from '../core/lines'

export interface HUDProps {
  /**
   * Estado de partida vigente (del bucle `useGameLoop`). El HUD solo LEE de él;
   * jamás lo muta. Se recibe el `GameState` completo por comodidad, pero el HUD
   * ignora deliberadamente `state.result` (la puntuación): esa información no se
   * muestra en partida (Req 18.2) y se reserva a las pantallas finales.
   */
  state: GameState
}

// Umbral (s) a partir del cual una espera se marca como "en peligro": a dos
// subpasos del límite de derrota. Solo afecta al resaltado visual, no a la
// lógica (la derrota la decide el Core cuando ω > WAIT_LIMIT).
const DANGER_OMEGA = WAIT_LIMIT - 10

/**
 * Formatea un tiempo en segundos de Tiempo_de_Juego como `mm:ss`. Negativos se
 * tratan como 0 (el reloj nunca retrocede por debajo de cero).
 */
function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const mm = Math.floor(total / 60)
  const ss = total % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

export function HUD({ state }: HUDProps): JSX.Element {
  // Líneas restantes: las Líneas_en_Retirada cuentan como usadas (Req 18.1).
  const used = state.lines.length + state.retiring.length
  const linesRemaining = MAX_LINES - used

  // Esperas vigentes: ω de cada Pasajero 'waiting', ordenadas de mayor a menor.
  const waits = state.passengers
    .filter((p) => p.status === 'waiting')
    .map((p) => ({ id: p.id, at: p.at, omega: p.omega }))
    .sort((a, b) => b.omega - a.omega)

  const maxOmega = waits.length > 0 ? waits[0].omega : 0
  const remainingTime = Math.max(0, GAME_DURATION - state.time)

  return (
    <section aria-label="Panel de partida" data-hud>
      {/* Reloj de Tiempo_de_Juego (Req 18.1). */}
      <div aria-label="Tiempo de juego">
        <span data-clock>{formatClock(state.time)}</span>{' '}
        <span data-clock-remaining aria-label="Tiempo restante">
          (quedan {formatClock(remainingTime)} de {formatClock(GAME_DURATION)})
        </span>
      </div>

      {/* Líneas restantes de 12; las líneas en retirada cuentan como usadas. */}
      <div aria-label="Líneas disponibles">
        Líneas:{' '}
        <span data-lines-remaining>{linesRemaining}</span> disponibles de{' '}
        {MAX_LINES}
        {' '}
        <span data-lines-used>
          ({used} en uso
          {state.retiring.length > 0
            ? `, ${state.retiring.length} en retirada`
            : ''}
          )
        </span>
      </div>

      {/* Contadores de espera: máximo ω (amenaza de derrota) y lista. */}
      <div aria-label="Esperas de pasajeros">
        <div>
          Espera máxima:{' '}
          <span
            data-max-omega
            data-omega-danger={maxOmega >= DANGER_OMEGA ? 'true' : 'false'}
            style={maxOmega >= DANGER_OMEGA ? { color: '#e6194b' } : undefined}
          >
            {maxOmega.toFixed(1)} s
          </span>{' '}
          / {WAIT_LIMIT} s
        </div>
        {waits.length === 0 ? (
          <p data-no-waits>Nadie espera ahora mismo.</p>
        ) : (
          <ul data-wait-list aria-label="Pasajeros esperando">
            {waits.map((w) => (
              <li
                key={`wait-${w.id}`}
                data-wait-passenger={w.id}
                data-omega-danger={w.omega >= DANGER_OMEGA ? 'true' : 'false'}
                style={w.omega >= DANGER_OMEGA ? { color: '#e6194b' } : undefined}
              >
                Pasajero #{w.id}
                {w.at !== null ? ` en estación #${w.at}` : ''}:{' '}
                {w.omega.toFixed(1)} s
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Avisos de editLines (Req 18.9). role="status" para lectores de pantalla. */}
      <div
        role="status"
        aria-live="polite"
        aria-label="Avisos"
        data-notices
      >
        {state.lastNotices.length === 0 ? (
          <p data-no-notices>Sin avisos.</p>
        ) : (
          <ul>
            {state.lastNotices.map((notice, i) => (
              <li
                key={`notice-${i}-${notice.code}`}
                data-notice
                data-notice-code={notice.code}
              >
                {notice.message}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/*
        Puntuación OCULTA en partida (Req 18.2): este HUD no muestra S*, S_H, la
        razón r ni las Estrellas, y ni siquiera recibe esos valores. La
        puntuación (`state.result`) solo se revela al terminar la partida en las
        pantallas finales (Task 13.2/13.3, `ui/FinalScreens.tsx`).
      */}
    </section>
  )
}

export default HUD
