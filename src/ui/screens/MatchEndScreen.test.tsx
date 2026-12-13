// ui/screens/MatchEndScreen.test.tsx — Pruebas de ejemplo del componente puro
// de fin de partida (feature mejoras-core, Tarea 10.1, K6).
//
// _Requirements: 6.1, 6.2, 6.4_

import { cleanup, render, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EvalResult } from '../../core/evaluate'
import { MatchEndScreen } from './MatchEndScreen'

afterEach(cleanup)

// Evaluación mínima para victoria con el número de estrellas indicado.
function evalWith(stars: 0 | 1 | 2 | 3): EvalResult {
  return { sStar: 1, sH: 1, r: 1, stars, optimalPaths: [], delivered: 0, usedReference: false }
}

describe('MatchEndScreen (mejoras-core, K6)', () => {
  it('derrota: título, subtítulo, 0 estrellas y botones', () => {
    const { getByText, container } = render(
      <MatchEndScreen
        outcome="lose"
        result={null}
        time={125}
        onRestart={() => {}}
        onMenu={() => {}}
      />,
    )

    expect(getByText('Partida terminada')).toBeInTheDocument()
    expect(getByText(/Un pasajero esperó demasiado/)).toBeInTheDocument()

    const starsEl = container.querySelector('[data-stars-display]')
    expect(starsEl?.getAttribute('data-stars')).toBe('0')
    expect(starsEl?.textContent).toBe('☆☆☆')

    expect(getByText('Tiempo: 02:05')).toBeInTheDocument()
    expect(getByText('Reiniciar')).toBeInTheDocument()
    expect(getByText('Menú')).toBeInTheDocument()
  })

  it('victoria: título y estrellas derivadas de result.stars', () => {
    const { getByText, container } = render(
      <MatchEndScreen
        outcome="win"
        result={evalWith(3)}
        time={300}
        onRestart={() => {}}
        onMenu={() => {}}
      />,
    )

    expect(getByText('¡Partida completa!')).toBeInTheDocument()
    // En victoria NO aparece el subtítulo de derrota.
    expect(container.textContent).not.toMatch(/esperó demasiado/)

    const starsEl = container.querySelector('[data-stars-display]')
    expect(starsEl?.getAttribute('data-stars')).toBe('3')
    expect(starsEl?.textContent).toBe('★★★')

    expect(getByText('Tiempo: 05:00')).toBeInTheDocument()
  })

  it('victoria con 1 estrella muestra ★☆☆', () => {
    const { container } = render(
      <MatchEndScreen
        outcome="win"
        result={evalWith(1)}
        time={0}
        onRestart={() => {}}
        onMenu={() => {}}
      />,
    )
    const starsEl = container.querySelector('[data-stars-display]')
    expect(starsEl?.textContent).toBe('★☆☆')
  })

  it('los botones invocan los callbacks', () => {
    const onRestart = vi.fn()
    const onMenu = vi.fn()
    const { getByText } = render(
      <MatchEndScreen
        outcome="win"
        result={evalWith(2)}
        time={10}
        onRestart={onRestart}
        onMenu={onMenu}
      />,
    )

    within(getByText('Reiniciar')).getByText('Reiniciar') // sanity
    getByText('Reiniciar').click()
    getByText('Menú').click()
    expect(onRestart).toHaveBeenCalledTimes(1)
    expect(onMenu).toHaveBeenCalledTimes(1)
  })
})
