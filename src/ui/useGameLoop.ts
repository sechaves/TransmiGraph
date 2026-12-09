// ui/useGameLoop.ts — Bucle de partida con requestAnimationFrame (Req 4.5).
//
// Este hook NO contiene lógica de juego: toda la mecánica vive en el Core puro
// (`core/sim/step.ts`). Su única responsabilidad es, en cada frame de
// `requestAnimationFrame`, medir el `dt` real transcurrido (en segundos de
// Tiempo_de_Juego) y llamar a `step(state, dt)`, guardando el estado resultante
// en el estado de React para que la UI (Board/HUD, Tasks 7/13) lo redibuje.
//
// Diseño:
//   - El estado vive en un `useState<GameState>`; el bucle lo avanza con
//     `step` (función pura). El `requestAnimationFrame` solo aporta el reloj.
//   - Se usa un `ref` para leer siempre el último estado dentro del callback de
//     rAF sin re-suscribir el bucle en cada render.
//   - `running` permite pausar/reanudar sin desmontar; al terminar la partida
//     (`outcome !== 'playing'`) el bucle deja de agendar frames.
//   - `dt` se acota a un máximo (MAX_FRAME_DT) para que una pestaña en segundo
//     plano no inyecte un salto enorme; `step` igualmente subdivide en subpasos.
//
// Nota sobre jsdom/pruebas: `requestAnimationFrame` existe en jsdom pero su
// temporización no es realista. La prueba de humo (`useGameLoop.test.tsx`)
// verifica el cableado del hook simulando frames con un rAF controlado; no mide
// tiempos reales. En producción usa el rAF del navegador.

import { useCallback, useEffect, useRef, useState } from 'react'
import { step, queueEdit, type GameState } from '../core/sim/step'
import type { LineEdit } from '../core/lines'

// Cota superior del `dt` de un frame (s de Tiempo_de_Juego). Evita saltos tras
// una pestaña inactiva; `step` subdivide en subpasos de <= 0,1 s de todos modos.
export const MAX_FRAME_DT = 0.25

export interface UseGameLoop {
  state: GameState
  running: boolean
  setRunning: (running: boolean) => void
  // Encola una edición de Líneas (la aplica el próximo `step`), Req 16.15.
  edit: (edit: LineEdit) => void
  // Reemplaza el estado (p. ej. reiniciar partida con otra Semilla).
  reset: (state: GameState) => void
}

/**
 * Avanza `initialState` llamando a `step` una vez por frame de rAF mientras
 * `running` sea cierto y la partida no haya terminado. Devuelve el estado
 * vigente y los controles mínimos para la UI.
 *
 * `speed` (por defecto 1) escala el `dt` ya acotado de cada frame: con `speed=2`
 * el Tiempo_de_Juego avanza al doble (Req 8.2/8.3). `step` NO conoce la
 * velocidad; el frame sigue solo midiendo `dt` y llamando a `step` una vez
 * (Req 9.2). Cambiar `speed` NO re-suscribe el efecto de rAF: se lee de un
 * `ref`, igual que `stateRef`.
 */
export function useGameLoop(
  initialState: GameState,
  initialRunning = true,
  speed = 1,
): UseGameLoop {
  const [state, setState] = useState<GameState>(initialState)
  const [running, setRunning] = useState<boolean>(initialRunning)

  // Ref al último estado para leerlo dentro del callback de rAF sin reiniciar
  // el efecto en cada avance. Se sincroniza en un efecto (no durante el render).
  const stateRef = useRef<GameState>(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])

  // Ref a la velocidad vigente: leerla en el `tick` evita re-suscribir el efecto
  // de rAF cuando el jugador cambia de x1 a x2 (Req 8.2/8.3).
  const speedRef = useRef<number>(speed)
  useEffect(() => {
    speedRef.current = speed
  }, [speed])

  const edit = useCallback((e: LineEdit) => {
    setState((prev) => queueEdit(prev, e))
  }, [])

  const reset = useCallback((next: GameState) => {
    setState(next)
  }, [])

  useEffect(() => {
    if (!running) return
    // No agendar frames si la partida ya terminó (Task 12 marcará el outcome).
    if (stateRef.current.outcome !== 'playing') return

    let frame = 0
    let last = performanceNow()

    const tick = (now: number): void => {
      const dt = Math.min((now - last) / 1000, MAX_FRAME_DT) * speedRef.current
      last = now
      if (dt > 0) {
        const advanced = step(stateRef.current, dt)
        stateRef.current = advanced
        setState(advanced)
        if (advanced.outcome !== 'playing') return // deja de agendar al terminar
      }
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running])

  return { state, running, setRunning, edit, reset }
}

// Reloj monótono en ms. `performance.now()` cuando existe; si no, `Date.now()`.
function performanceNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}
