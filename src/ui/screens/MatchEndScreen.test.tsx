// ui/screens/MatchEndScreen.test.tsx — Pruebas de ejemplo del componente puro
// de fin de partida (feature mejoras-core, K6; rediseño visual modal).

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EvalResult } from '../../core/evaluate'
import { MatchEndScreen } from './MatchEndScreen'

afterEach(cleanup)

// Evaluación mínima para victoria con el número de estrellas indicado.
function evalWith(stars: 0 | 1 | 2 | 3): EvalResult {
  return { sStar: 1, sH: 1, r: 1, stars, optimalPaths: [], delivered: 0, usedReference: false }
}

// Nº de estrellas "encendidas" (data-on="true") en el display.
function starsOn(container: HTMLElement): number {
  return container.querySelectorAll('[data-stars-display] .tg-star[data-on="true"]').length
}

describe('MatchEndScreen (mejoras-core, K6 — rediseño modal)', () => {
  it('derrota: insignia, título, motivo, 0 estrellas y botones', () => {
    const { getByText, container } = render(
      <MatchEndScreen
        outcome="lose"
        result={null}
        time={125}
        onRestart={() => {}}
        onMenu={() => {}}
        onViewMap={() => {}}
      />,
    )

    expect(getByText('DERROTA')).toBeInTheDocument()
    expect(getByText('Fin de la partida')).toBeInTheDocument()
    expect(container.textContent).toMatch(/esperó más de 60 segundos/)

    const starsEl = container.querySelector('[data-stars-display]')
    expect(starsEl?.getAttribute('data-stars')).toBe('0')
    expect(starsOn(container)).toBe(0)

    // Tiempo: etiqueta + valor formateado (02:05).
    expect(getByText('02:05')).toBeInTheDocument()
    expect(getByText('Reiniciar')).toBeInTheDocument()
    expect(getByText('Menú')).toBeInTheDocument()
    expect(getByText('Ver mapa')).toBeInTheDocument()
  })

  it('victoria: insignia, título y estrellas derivadas de result.stars', () => {
    const { getByText, container } = render(
      <MatchEndScreen
        outcome="win"
        result={evalWith(3)}
        time={300}
        onRestart={() => {}}
        onMenu={() => {}}
        onViewMap={() => {}}
      />,
    )

    expect(getByText('VICTORIA')).toBeInTheDocument()
    expect(getByText('¡Partida completada!')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/esperó más de 60/)

    const starsEl = container.querySelector('[data-stars-display]')
    expect(starsEl?.getAttribute('data-stars')).toBe('3')
    expect(starsOn(container)).toBe(3)

    expect(getByText('05:00')).toBeInTheDocument()
  })

  it('victoria con 1 estrella enciende solo la primera', () => {
    const { container } = render(
      <MatchEndScreen
        outcome="win"
        result={evalWith(1)}
        time={0}
        onRestart={() => {}}
        onMenu={() => {}}
        onViewMap={() => {}}
      />,
    )
    const starsEl = container.querySelector('[data-stars-display]')
    expect(starsEl?.getAttribute('data-stars')).toBe('1')
    expect(starsOn(container)).toBe(1)
  })

  it('los botones invocan los callbacks (Reiniciar, Menú, Ver mapa)', () => {
    const onRestart = vi.fn()
    const onMenu = vi.fn()
    const onViewMap = vi.fn()
    const { getByText } = render(
      <MatchEndScreen
        outcome="win"
        result={evalWith(2)}
        time={10}
        onRestart={onRestart}
        onMenu={onMenu}
        onViewMap={onViewMap}
      />,
    )

    getByText('Reiniciar').click()
    getByText('Menú').click()
    getByText('Ver mapa').click()
    expect(onRestart).toHaveBeenCalledTimes(1)
    expect(onMenu).toHaveBeenCalledTimes(1)
    expect(onViewMap).toHaveBeenCalledTimes(1)
  })

  // Regresión del bug "00:00": el modal re-renderiza (por sus propias
  // animaciones) y antes eso reiniciaba el contador del tiempo a 0 porque el
  // `format` inline cambiaba de identidad en cada render. Tras varios
  // re-render el tiempo DEBE seguir mostrando su valor, no "00:00".
  it('el tiempo se mantiene tras re-render (regresión bug 00:00)', () => {
    const props = {
      outcome: 'win' as const,
      result: evalWith(3),
      time: 300,
      onRestart: () => {},
      onMenu: () => {},
      onViewMap: () => {},
    }
    const { getByText, rerender, queryByText } = render(<MatchEndScreen {...props} />)
    expect(getByText('05:00')).toBeInTheDocument()
    // Re-render varias veces con las MISMAS props (identidad nueva de callbacks
    // y del `format` inline interno): el tiempo no debe caer a 00:00.
    for (let i = 0; i < 3; i++) {
      rerender(<MatchEndScreen {...props} onMenu={() => {}} />)
    }
    expect(getByText('05:00')).toBeInTheDocument()
    expect(queryByText('00:00')).toBeNull()
  })
})
