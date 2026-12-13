// ui/MatchView.toast.test.tsx — Prueba del Toast de Avisos de edición rechazada
// (feature mejoras-core, Tarea 11.1, K7).
//
// Verifica el ciclo de vida del Toast: cuando `state.lastNotices` CRECE respecto
// al render anterior (una edición fue rechazada), MatchView muestra `.tg-toast`
// con el texto del Aviso tomado de `NOTICE_MESSAGES` y lo oculta a los 3 000 ms.
//
// Como en jsdom la conversión de coordenadas del SVG no aplica el gesto de
// trazado de forma fiable (lo documenta MatchView.test.tsx, Task 7.3), aquí se
// MOCKEA `useGameLoop` para controlar el `GameState` que ve MatchView y empujar
// un Aviso de forma determinista. El `state` base es un `createGame` real, así
// que el resto de MatchView se renderiza con datos válidos.
//
// _Requirements: 7.1, 7.2_

import { useState } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import bogotaMap from '../data/bogota.json'
import { NOTICE_MESSAGES } from '../core/lines'
import { createGame, type GameState } from '../core/sim/step'
import type { UseGameLoop } from './useGameLoop'

// Setter capturado del hook mockeado: el test lo usa para empujar un nuevo
// `GameState` (p. ej. con un Aviso recién añadido) y provocar un re-render.
let pushState: ((s: GameState) => void) | null = null

vi.mock('./useGameLoop', () => {
  return {
    MAX_FRAME_DT: 0.25,
    useGameLoop: (initialState: GameState): UseGameLoop => {
      // Hook real con `useState` para que el re-render funcione; se expone el
      // setter al test vía `pushState`.
      const [state, setState] = useState<GameState>(initialState)
      pushState = setState
      return {
        state,
        running: true,
        setRunning: () => {},
        edit: () => {},
        reset: (s: GameState) => setState(s),
      }
    },
  }
})

// Import DESPUÉS del mock para que MatchView tome el hook mockeado.
import MatchView from './MatchView'

afterEach(() => {
  cleanup()
  pushState = null
})

function loadBogotaMap(): GameMap {
  const result = loadMap(bogotaMap)
  if (!result.ok) throw new Error(result.error.message)
  return result.map
}

describe('MatchView (K7): Toast de Avisos de edición rechazada', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('muestra .tg-toast con el texto del Aviso y lo oculta tras 3 000 ms', () => {
    const map = loadBogotaMap()
    const base = createGame(123, map, [])
    const { container } = render(<MatchView map={map} onExit={() => {}} />)

    // Sin Avisos al inicio: no hay Toast.
    expect(container.querySelector('.tg-toast')).toBeNull()

    // Empuja un estado con un Aviso nuevo (lastNotices crece de 0 a 1).
    act(() => {
      pushState?.({
        ...base,
        lastNotices: [{ code: 'BACKTRACK', message: NOTICE_MESSAGES.BACKTRACK }],
      })
    })

    // El Toast aparece con el mensaje de BACKTRACK.
    const toast = container.querySelector('.tg-toast')
    expect(toast).not.toBeNull()
    expect(toast?.textContent).toBe(NOTICE_MESSAGES.BACKTRACK)

    // Tras 3 000 ms el Toast desaparece.
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(container.querySelector('.tg-toast')).toBeNull()
  })

  it('un segundo Aviso reemplaza el texto y reinicia el temporizador', () => {
    const map = loadBogotaMap()
    const base = createGame(123, map, [])
    const { container } = render(<MatchView map={map} onExit={() => {}} />)

    act(() => {
      pushState?.({
        ...base,
        lastNotices: [{ code: 'BACKTRACK', message: NOTICE_MESSAGES.BACKTRACK }],
      })
    })
    expect(container.querySelector('.tg-toast')?.textContent).toBe(NOTICE_MESSAGES.BACKTRACK)

    // A los 2 s, un nuevo Aviso (lastNotices crece a 2): cambia el texto.
    act(() => {
      vi.advanceTimersByTime(2000)
      pushState?.({
        ...base,
        lastNotices: [
          { code: 'BACKTRACK', message: NOTICE_MESSAGES.BACKTRACK },
          { code: 'MAX_LINES', message: NOTICE_MESSAGES.MAX_LINES },
        ],
      })
    })
    expect(container.querySelector('.tg-toast')?.textContent).toBe(NOTICE_MESSAGES.MAX_LINES)

    // El temporizador se reinició: 2 s después (4 s del primero) sigue visible.
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(container.querySelector('.tg-toast')?.textContent).toBe(NOTICE_MESSAGES.MAX_LINES)

    // A los 3 s del segundo Aviso, desaparece.
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(container.querySelector('.tg-toast')).toBeNull()
  })
})
