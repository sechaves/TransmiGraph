// ui/MatchView.tsx — Pantalla de partida en vivo del Modo_Partida (Fase 1).
//
// Feature: transmigraph-partida. Task 3.1 (esqueleto con reloj corriendo y Board).
//
// MatchView es el componente CONTENEDOR del Modo_Partida (Decisión D1 del
// diseño): orquesta el Game_Loop (`useGameLoop`) sobre un estado inicial creado
// con `createGame` y la Semilla fija, y DERIVA del `GameState` todo lo que el
// `Board` dibuja. NO contiene lógica de juego: el avance del estado pasa
// EXCLUSIVAMENTE por `step` a través del hook (Req 9.1, 9.4). MatchView solo lee
// `state` y lo traduce a props del `Board`.
//
// Alcance de Task 3.1 (esqueleto):
//   - Estado inicial con `createGame(MATCH_SEED, map, [])` (sin Líneas al empezar).
//   - `useGameLoop(initial, true)` → arranca corriendo: el Reloj avanza solo.
//   - Board con `stage` (revelado progresivo automático al avanzar la Etapa),
//     `lines` y los Símbolos de los Pasajeros en estado 'waiting'.
//   - Reloj mínimo (`formatClock`) y botón «Menú» (`onExit`).
//
// Fuera de alcance aquí (tareas posteriores): HUD con velocidad/pausa/reinicio
// (Task 4), Buses interpolados (Task 5), trazado de Líneas en vivo (Task 7) y
// adorno de espera por Pasajero (Task 6). Esta tarea NO integra la pantalla en
// `GamePage` (Task 3.2) ni añade pruebas RTL (Task 3.3).

import { useMemo, type JSX } from 'react'
import type { GameMap } from '../core/map'
import type { Passenger } from '../core/passengers'
import { createGame } from '../core/sim/step'
import { useGameLoop } from './useGameLoop'
import { formatClock } from './matchFormat'
import { Board } from './Board'

/**
 * Semilla fija de la partida (Req 1.3). Coincide con `DEFAULT_EVALUATION_SEED`
 * del Modo_Evaluación (exportada por `LineEditor.tsx`, valor 12345) para que
 * ambas partidas sean reproducibles y comparables. Se declara aquí como
 * constante propia para no acoplar MatchView al LineEditor del otro modo.
 */
export const MATCH_SEED = 12345

export interface MatchViewProps {
  /** Mapa ya validado por `loadMap` (MatchView asume validez; no revalida). */
  map: GameMap
  /** Vuelve a la Pantalla_de_Inicio (botón «Menú»). */
  onExit: () => void
}

/**
 * Pantalla de partida en vivo. Crea el estado inicial reproducible con la
 * Semilla fija, corre el Game_Loop y dibuja el `Board` a partir del `GameState`.
 *
 * Datos derivados del `state` (solo lectura, sin recálculo — Req 9.4):
 *   - `stage`   → `state.stage` (el Board dibuja exactamente V_k; el revelado
 *                 progresivo es automático al avanzar la Etapa, Req 3).
 *   - `lines`   → `state.lines`.
 *   - `passengers` → `state.passengers` filtrados a `status === 'waiting'`
 *                 (un Símbolo por Pasajero en espera, Req 4).
 *   - Reloj     → `formatClock(state.time)` (Req 2).
 */
export function MatchView({ map, onExit }: MatchViewProps): JSX.Element {
  // Estado inicial reproducible, sin Líneas al empezar (Req 1.3). `useMemo` lo
  // recrea solo si cambia el `map`, de modo que un re-render no reinicia la
  // partida.
  const initial = useMemo(() => createGame(MATCH_SEED, map, []), [map])

  // Arranca corriendo: el hook agenda frames de rAF y avanza con `step`
  // (Req 1.4, 9.1). Task 3.1 solo lee `state`; los controles (pausa/velocidad/
  // reinicio/edición) se cablean en tareas posteriores.
  const { state } = useGameLoop(initial, true)

  // Símbolos de Pasajero: solo los que están en espera (Req 4.2). Se proyectan
  // al tipo `Passenger` que el Board consume (id/origin/type/appearsAt); el
  // Board solo usa `origin`/`type` vía `waitingSymbols`. `SimPassenger.appearsAt`
  // es opcional de forma aditiva en el Core, así que se satura a 0 si falta.
  const waiting: Passenger[] = state.passengers
    .filter((p) => p.status === 'waiting')
    .map((p) => ({
      id: p.id,
      origin: p.origin,
      type: p.type,
      appearsAt: p.appearsAt ?? 0,
    }))

  return (
    <div className="tg-play">
      <header className="tg-play-bar">
        <span className="tg-match-clock" data-testid="match-clock">
          {formatClock(state.time)}
        </span>
        <span className="tg-spacer" style={{ flex: 1 }} />
        <button
          type="button"
          className="tg-btn"
          data-testid="match-exit"
          onClick={onExit}
        >
          Menú
        </button>
      </header>

      <div className="tg-play-map">
        <Board
          map={map}
          stage={state.stage}
          lines={state.lines}
          passengers={waiting}
          ariaLabel="Mapa de la partida en vivo"
        />
      </div>
    </div>
  )
}

export default MatchView
