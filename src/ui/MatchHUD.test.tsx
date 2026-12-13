// ui/MatchHUD.test.tsx — Prueba unitaria presentacional del HUD del Modo_Partida.
//
// Feature: transmigraph-partida (Task 4.3). `MatchHUD` es un componente
// PRESENTACIONAL PURO: dado un conjunto de props renderiza siempre la misma
// salida y emite las intenciones del jugador por callbacks, sin estado interno
// ni lógica de juego. Aquí lo renderizamos con props controladas y verificamos
// ese contrato de presentación y emisión, SIN requestAnimationFrame (es rápido).
//
// Qué se cubre (sobre la interfaz real de MatchHUD.tsx):
//   - Control de Velocidad_de_Partida x1/x2 dentro de `match-speed`: el activo
//     refleja `speed` vía `aria-pressed`; clic en x1/x2 emite `onSpeed(1|2)`
//     (Req 8.1, 8.2, 8.3).
//   - `match-max-omega` formatea `maxOmega` con `formatOmega` (Req 7.6).
//   - `match-run` muestra "Pausar"/"Reanudar" según `running` y emite
//     `onToggleRun` (Req 8.4, 8.5).
//   - `match-reset` emite `onReset` (Req 8.6); `match-exit` emite `onExit`.
//   - `match-clock` muestra `formatClock(time)` (Req 2.1).
//   - NO hay puntuación ni estrellas (Fase 2 fuera de alcance, Req 10.3).

import { cleanup, fireEvent, render, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MatchHUD, type MatchHUDProps } from './MatchHUD'
import { formatClock, formatOmega } from './matchFormat'

afterEach(cleanup)

// Props base con callbacks espiables; cada test sobreescribe lo que necesita.
function makeProps(overrides: Partial<MatchHUDProps> = {}): MatchHUDProps {
  return {
    time: 0,
    speed: 1,
    running: true,
    maxOmega: 0,
    onSpeed: vi.fn(),
    onToggleRun: vi.fn(),
    onReset: vi.fn(),
    onExit: vi.fn(),
    ...overrides,
  }
}

// Localiza el botón de una opción de velocidad (texto "x1" / "x2") dentro del
// grupo `match-speed`, usando los nombres/roles reales de MatchHUD.
function speedButton(speedGroup: HTMLElement, option: 1 | 2): HTMLElement {
  return within(speedGroup).getByText(`x${option}`)
}

describe('MatchHUD (Task 4.3): HUD presentacional puro', () => {
  it('ofrece opciones x1 y x2; el activo refleja `speed` y el clic emite onSpeed', () => {
    const onSpeed = vi.fn()
    // speed=2 ⇒ el botón x2 está activo (aria-pressed) y el x1 no.
    const { getByTestId } = render(
      <MatchHUD {...makeProps({ speed: 2, onSpeed })} />,
    )

    const group = getByTestId('match-speed')
    const x1 = speedButton(group, 1)
    const x2 = speedButton(group, 2)

    expect(x1.getAttribute('aria-pressed')).toBe('false')
    expect(x2.getAttribute('aria-pressed')).toBe('true')

    // Clic en x1 emite onSpeed(1); clic en x2 emite onSpeed(2).
    fireEvent.click(x1)
    expect(onSpeed).toHaveBeenLastCalledWith(1)
    fireEvent.click(x2)
    expect(onSpeed).toHaveBeenLastCalledWith(2)
  })

  it('con speed=1 el botón x1 es el activo', () => {
    const { getByTestId } = render(<MatchHUD {...makeProps({ speed: 1 })} />)
    const group = getByTestId('match-speed')
    expect(speedButton(group, 1).getAttribute('aria-pressed')).toBe('true')
    expect(speedButton(group, 2).getAttribute('aria-pressed')).toBe('false')
  })

  it('muestra el mayor ω formateado con formatOmega', () => {
    const { getByTestId } = render(<MatchHUD {...makeProps({ maxOmega: 42 })} />)
    // Contrato: coincide con el helper puro (p. ej. 42 → "42 s").
    expect(getByTestId('match-max-omega').textContent).toBe(formatOmega(42))
    expect(getByTestId('match-max-omega').textContent).toBe('42 s')
  })

  it('el botón de correr muestra "Pausar" cuando running y emite onToggleRun', () => {
    const onToggleRun = vi.fn()
    const { getByTestId } = render(
      <MatchHUD {...makeProps({ running: true, onToggleRun })} />,
    )
    const run = getByTestId('match-run')
    expect(run.textContent).toBe('Pausar')
    fireEvent.click(run)
    expect(onToggleRun).toHaveBeenCalledTimes(1)
  })

  it('el botón de correr muestra "Reanudar" cuando está en pausa', () => {
    const { getByTestId } = render(<MatchHUD {...makeProps({ running: false })} />)
    expect(getByTestId('match-run').textContent).toBe('Reanudar')
  })

  it('el botón de reiniciar emite onReset y el de menú emite onExit', () => {
    const onReset = vi.fn()
    const onExit = vi.fn()
    const { getByTestId } = render(
      <MatchHUD {...makeProps({ onReset, onExit })} />,
    )
    fireEvent.click(getByTestId('match-reset'))
    expect(onReset).toHaveBeenCalledTimes(1)
    fireEvent.click(getByTestId('match-exit'))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('muestra el Reloj con formatClock(time)', () => {
    const { getByTestId, rerender } = render(
      <MatchHUD {...makeProps({ time: 0 })} />,
    )
    expect(getByTestId('match-clock').textContent).toBe('00:00')
    expect(getByTestId('match-clock').textContent).toBe(formatClock(0))

    rerender(<MatchHUD {...makeProps({ time: 75 })} />)
    expect(getByTestId('match-clock').textContent).toBe(formatClock(75))
    expect(getByTestId('match-clock').textContent).toBe('01:15')
  })

  it('NO muestra puntuación ni estrellas (Fase 2 fuera de alcance)', () => {
    const { queryByTestId, container } = render(
      <MatchHUD {...makeProps({ time: 120, maxOmega: 55 })} />,
    )
    // No existe un indicador de puntuación en el HUD de Fase 1.
    expect(queryByTestId('match-score')).toBeNull()
    expect(queryByTestId('match-stars')).toBeNull()
    // Ni símbolo de estrella ni la palabra "estrella(s)" en ninguna parte.
    expect(container.textContent).not.toMatch(/★/)
    expect(container.textContent).not.toMatch(/estrella/i)
  })
})

describe('MatchHUD (mejoras-visual, Task 3): ghost buttons + dot semáforo ω', () => {
  it('los botones Pausar, Reiniciar y Menú usan la clase tg-btn--ghost-white', () => {
    const { getByTestId } = render(<MatchHUD {...makeProps()} />)
    expect(getByTestId('match-run').classList.contains('tg-btn--ghost-white')).toBe(true)
    expect(getByTestId('match-reset').classList.contains('tg-btn--ghost-white')).toBe(true)
    expect(getByTestId('match-exit').classList.contains('tg-btn--ghost-white')).toBe(true)
  })

  it('el indicador de ω contiene un .tg-omega-dot con data-level verde para omega = 0', () => {
    const { getByTestId } = render(<MatchHUD {...makeProps({ maxOmega: 0 })} />)
    const dot = getByTestId('match-max-omega').querySelector('.tg-omega-dot')
    expect(dot).not.toBeNull()
    expect(dot?.getAttribute('data-level')).toBe('green')
  })

  it('el .tg-omega-dot es ámbar para omega = 20', () => {
    const { getByTestId } = render(<MatchHUD {...makeProps({ maxOmega: 20 })} />)
    const dot = getByTestId('match-max-omega').querySelector('.tg-omega-dot')
    expect(dot?.getAttribute('data-level')).toBe('amber')
  })

  it('el .tg-omega-dot es rojo para omega = 60', () => {
    const { getByTestId } = render(<MatchHUD {...makeProps({ maxOmega: 60 })} />)
    const dot = getByTestId('match-max-omega').querySelector('.tg-omega-dot')
    expect(dot?.getAttribute('data-level')).toBe('red')
  })
})
