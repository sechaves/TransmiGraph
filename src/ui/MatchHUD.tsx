// ui/MatchHUD.tsx — HUD de partida del Modo_Partida (Fase 1, Task 4.1).
//
// Feature: transmigraph-partida.
//
// MatchHUD es un componente PRESENTACIONAL PURO: no contiene lógica de juego,
// no avanza el estado ni crea partidas; solo FORMATEA los datos que recibe por
// props (vía los helpers puros de `./matchFormat`) y EMITE las intenciones del
// jugador mediante callbacks. La orquestación del Game_Loop (velocidad, pausa,
// reinicio, salida) vive en `MatchView` (Task 4.2), que cablea estos callbacks.
//
// Alcance de Task 4.1 (SOLO el HUD):
//   - Reloj con `formatClock(time)` (Req 2.1).
//   - Control de Velocidad_de_Partida con las dos opciones x1/x2 (Req 8.1);
//     marca la activa según `speed` y emite `onSpeed(1)` / `onSpeed(2)`.
//   - Botón Pausar/Reanudar que refleja `running` y emite `onToggleRun`
//     (Req 8.4, 8.5).
//   - Botón Reiniciar que emite `onReset` (Req 8.6).
//   - Indicador_de_Mayor_Espera con `formatOmega(maxOmega)` (Req 7.6/HUD).
//   - Botón «Menú» que emite `onExit`.
//
// FASE 2, FUERA DE ALCANCE (NO se muestra): puntuación ni estrellas (Req 10.3).

import type { JSX } from 'react'
import { formatClock, formatOmega } from './matchFormat'

export interface MatchHUDProps {
  /** Tiempo_de_Juego acumulado en segundos (`Game_State.time`). */
  time: number
  /** Velocidad_de_Partida vigente: x1 (Normal) o x2 (doble). */
  speed: 1 | 2
  /** `true` si el Game_Loop está corriendo; `false` si está en Pausa. */
  running: boolean
  /** Mayor ω entre los Pasajeros en estado 'waiting' (0 si no hay). */
  maxOmega: number
  /** Selecciona la Velocidad_de_Partida (Req 8.2, 8.3). */
  onSpeed: (speed: 1 | 2) => void
  /** Alterna Pausa/Reanudación del Game_Loop (Req 8.4, 8.5). */
  onToggleRun: () => void
  /** Reinicia la partida con la misma Semilla (Req 8.6). */
  onReset: () => void
  /** Vuelve a la Pantalla_de_Inicio (botón «Menú»). */
  onExit: () => void
}

/** Opciones de Velocidad_de_Partida que ofrece el control (solo x1 y x2). */
const SPEED_OPTIONS: ReadonlyArray<1 | 2> = [1, 2]

/**
 * Clasifica la mayor espera ω en un nivel de semáforo para el
 * Indicador_de_Mayor_Espera del HUD (Req 3.4). Función pura, sin estado.
 *
 * Umbrales (ω en segundos):
 *   - `ω < 20`        → 'green'  (espera cómoda)
 *   - `20 <= ω < 60`  → 'amber'  (espera creciente)
 *   - `ω >= 60`       → 'red'    (espera crítica)
 *
 * Entradas negativas o no finitas (`NaN`, `±Infinity`) se tratan como 'green':
 * representan la ausencia de espera o un dato inválido, nunca una alerta.
 */
// Helper puro co-ubicado con el componente que lo consume (Req 3.4). No es un
// componente, así que se exime de la regla de React Fast Refresh que exige que
// un módulo con componentes solo exporte componentes.
// eslint-disable-next-line react-refresh/only-export-components
export function omegaWaitLevel(omega: number): 'green' | 'amber' | 'red' {
  if (!Number.isFinite(omega) || omega < 20) return 'green'
  if (omega < 60) return 'amber'
  return 'red'
}

/**
 * HUD de la partida en vivo. Componente puro: dado un conjunto de props,
 * renderiza siempre la misma salida y comunica las acciones del jugador por
 * callbacks, sin estado interno de juego.
 */
export function MatchHUD({
  time,
  speed,
  running,
  maxOmega,
  onSpeed,
  onToggleRun,
  onReset,
  onExit,
}: MatchHUDProps): JSX.Element {
  return (
    <header className="tg-play-bar tg-match-hud">
      {/* Reloj (Req 2.1): Tiempo_de_Juego como mm:ss. */}
      <span className="tg-match-clock" data-testid="match-clock">
        {formatClock(time)}
      </span>

      {/* Control de Velocidad_de_Partida (Req 8.1): solo x1 y x2. Cada opción
          es un botón con `aria-pressed` según la velocidad activa. */}
      <div
        className="tg-match-speed"
        role="group"
        aria-label="Velocidad de partida"
        data-testid="match-speed"
      >
        {SPEED_OPTIONS.map((option) => (
          <button
            key={option}
            type="button"
            className="tg-chip"
            aria-pressed={speed === option}
            onClick={() => onSpeed(option)}
          >
            x{option}
          </button>
        ))}
      </div>

      {/* Pausar/Reanudar (Req 8.4, 8.5): el texto refleja el estado actual. */}
      <button
        type="button"
        className="tg-btn tg-btn--ghost-white"
        data-testid="match-run"
        onClick={onToggleRun}
      >
        {running ? 'Pausar' : 'Reanudar'}
      </button>

      {/* Reiniciar (Req 8.6): vuelve al estado inicial con la misma Semilla. */}
      <button
        type="button"
        className="tg-btn tg-btn--ghost-white"
        data-testid="match-reset"
        onClick={onReset}
      >
        Reiniciar
      </button>

      {/* Indicador_de_Mayor_Espera (Req 7.6/HUD): mayor ω de los 'waiting'.
          El dot semáforo (Req 3.4) traduce ω a un nivel de color según
          `omegaWaitLevel`, antes del valor numérico formateado. */}
      <span className="tg-match-max-omega" data-testid="match-max-omega">
        <span className="tg-omega-dot" data-level={omegaWaitLevel(maxOmega)} />
        {formatOmega(maxOmega)}
      </span>

      <span className="tg-spacer" style={{ flex: 1 }} />

      {/* Salida al menú (Pantalla_de_Inicio). */}
      <button
        type="button"
        className="tg-btn tg-btn--ghost-white"
        data-testid="match-exit"
        onClick={onExit}
      >
        Menú
      </button>
    </header>
  )
}

export default MatchHUD
