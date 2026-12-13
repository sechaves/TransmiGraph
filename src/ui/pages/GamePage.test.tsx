import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import GamePage from './GamePage'

/**
 * Prueba de humo del flujo de pantallas simplificado (mejoras-visual, S1):
 * inicio -> (modal de instrucciones) | inicio -> partida (MatchView).
 *
 * El antiguo flujo «Jugar/resultado» (Modo_Evaluación con LineEditor y
 * ResultScreen) se retiró de GamePage (Req 1.1-1.6): ya no existe el botón
 * «Jugar» ni la pantalla de resultado. Solo se verifica que la navegación
 * entre las dos pantallas supervivientes funciona.
 */
describe('GamePage (flujo de pantallas simplificado)', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  function renderPage() {
    return render(
      <MemoryRouter initialEntries={['/']}>
        <GamePage />
      </MemoryRouter>,
    )
  }

  it('arranca en la pantalla de inicio con los botones Iniciar partida y Cómo se juega (Req 1.2, 1.3, 1.4)', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'TransmiGraph' })).toBeInTheDocument()
    // Req 1.2: el botón «Jugar» ya no existe en el flujo simplificado.
    expect(screen.queryByRole('button', { name: 'Jugar' })).toBeNull()
    // Req 1.3: «Iniciar partida» monta la partida en vivo.
    expect(screen.getByRole('button', { name: 'Iniciar partida' })).toBeInTheDocument()
    // Req 1.4: «Cómo se juega» abre el modal de instrucciones.
    expect(screen.getByRole('button', { name: 'Cómo se juega' })).toBeInTheDocument()
    // Req 6.1, 6.3: enlace al repositorio con el texto «Código abierto» que
    // apunta a GitHub y abre en una pestaña nueva.
    const githubLink = screen.getByRole('link', { name: /Código abierto/i })
    expect(githubLink).toHaveAttribute('href', 'https://github.com/sechaves/TransmiGraph')
    expect(githubLink).toHaveAttribute('target', '_blank')
    expect(githubLink).toHaveAttribute('rel', 'noopener noreferrer')
    // Req 6.2: footer con los créditos del equipo.
    expect(screen.getByText(/Matemáticas Discretas I/)).toBeInTheDocument()
  })

  it('abre y cierra el modal de instrucciones (Req 1.4)', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Cómo se juega' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Cómo se juega')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Entendido' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  // Sin mapa importado en localStorage, GamePage arranca con el Mapa_Bogotá por
  // defecto y permite entrar a la partida sin error.
  it('arranca con el Mapa_Bogotá por defecto y muestra el menú sin error', () => {
    renderPage() // beforeEach ya limpió localStorage: se usa el mapa por defecto.
    // No aparece el mensaje de "no hay mapa válido": el default cargó bien.
    expect(screen.queryByText(/No hay un mapa válido para jugar/i)).toBeNull()
    expect(screen.getByRole('button', { name: 'Iniciar partida' })).toBeInTheDocument()
  }, 20000)

  // --- Modo_Partida (Req 1.3) ---
  // La partida monta MatchView, que arranca el Game_Loop con requestAnimationFrame.
  // Para montar y ver el reloj a 00:00 no hace falta avanzar el tiempo, pero sí
  // controlamos rAF para que el loop no agende frames reales durante la prueba.
  describe('entrada al Modo_Partida (Req 1.2, 1.3, 1.5)', () => {
    beforeEach(() => {
      // rAF controlado: no-op que no agenda nada, de modo que el loop monta sin
      // avanzar el tiempo ni dejar frames pendientes tras el desmontaje.
      vi.stubGlobal('requestAnimationFrame', (() => 0) as typeof requestAnimationFrame)
      vi.stubGlobal('cancelAnimationFrame', (() => {}) as typeof cancelAnimationFrame)
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it('al pulsar «Iniciar partida» monta MatchView (Req 1.3) y no el editor de líneas (Req 1.5)', () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Iniciar partida' }))
      // MatchView expone su Reloj con data-testid="match-clock" a 00:00 en t=0.
      const clock = screen.getByTestId('match-clock')
      expect(clock).toBeInTheDocument()
      expect(clock.textContent).toBe('00:00')
      // El Modo_Evaluación se retiró: el editor de líneas NO está montado.
      expect(screen.queryByLabelText('Editor de líneas')).toBeNull()
    }, 20000)

    it('«Menú» desde la partida vuelve a la Pantalla_de_Inicio', () => {
      renderPage()
      fireEvent.click(screen.getByRole('button', { name: 'Iniciar partida' }))
      expect(screen.getByTestId('match-clock')).toBeInTheDocument()
      // El botón «Menú» de MatchView vuelve a inicio.
      fireEvent.click(screen.getByRole('button', { name: 'Menú' }))
      expect(screen.queryByTestId('match-clock')).toBeNull()
      // Vuelve a verse el botón de la Pantalla_de_Inicio.
      expect(screen.getByRole('button', { name: 'Iniciar partida' })).toBeInTheDocument()
    }, 20000)
  })
})
