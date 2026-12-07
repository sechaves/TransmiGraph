import { render, screen, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, beforeEach } from 'vitest'
import GamePage from './GamePage'

/**
 * Prueba de humo del flujo de pantallas del AVANCE:
 * inicio -> (modal de instrucciones) -> juego -> evaluar -> resultado.
 * No re-verifica la matemática (eso lo cubren las pruebas del core y del
 * LineEditor); solo que la navegación entre pantallas funciona.
 */
describe('GamePage (flujo de pantallas del AVANCE)', () => {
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

  it('arranca en la pantalla de inicio con los botones Jugar y Cómo se juega', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'TransmiGraph' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Jugar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cómo se juega' })).toBeInTheDocument()
  })

  it('abre y cierra el modal de instrucciones', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Cómo se juega' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Cómo se juega')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Entendido' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('pasa a la pantalla de juego al pulsar Jugar y muestra el editor de líneas', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Jugar' }))
    expect(screen.getByLabelText('Editor de líneas')).toBeInTheDocument()
    // La puntuación del panel interno queda oculta (la muestra la pantalla de resultado).
    expect(screen.queryByLabelText('Resultado de la evaluación')).toBeNull()
  })

  // Task 1.8 (transmigraph-ux), Req 1.9: sin mapa importado en localStorage, el
  // Modo_Juego arranca con el Mapa_Bogotá por defecto y permite entrar al juego
  // (el editor de líneas se monta) sin error. Timeout generoso: montar el Board
  // con el mapa real de 62 estaciones puede tardar en jsdom.
  it('arranca con el Mapa_Bogotá por defecto y monta el juego sin error', () => {
    renderPage() // beforeEach ya limpió localStorage: se usa el mapa por defecto.
    // No aparece el mensaje de "no hay mapa válido": el default cargó bien.
    expect(screen.queryByText(/No hay un mapa válido para jugar/i)).toBeNull()
    // Se puede entrar al juego y el editor de líneas se monta con el mapa default.
    fireEvent.click(screen.getByRole('button', { name: 'Jugar' }))
    expect(screen.getByLabelText('Editor de líneas')).toBeInTheDocument()
  }, 20000)

  // Timeout generoso: evaluar sobre el Mapa_Bogotá real (62 estaciones) genera
  // y recorre más pasajeros en jsdom y puede superar los 5 s por defecto.
  it('al evaluar muestra la pantalla de resultado con estrellas y métricas', () => {
    const { container } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Jugar' }))
    // Evaluar sin trazar líneas: P no vacío, S_H = ∞ (sin red) → 0★, pero la
    // pantalla de resultado debe aparecer igual con sus métricas.
    fireEvent.click(screen.getByRole('button', { name: 'Evaluar' }))
    const result = container.querySelector('[data-result-screen]')
    expect(result).not.toBeNull()
    const stars = Number(result?.getAttribute('data-stars'))
    expect(stars).toBeGreaterThanOrEqual(0)
    expect(stars).toBeLessThanOrEqual(3)
    expect(container.querySelector('[data-sstar]')?.textContent).toBeTruthy()
    expect(container.querySelector('[data-sh]')?.textContent).toBeTruthy()
    // Botón para volver a intentar.
    expect(screen.getByRole('button', { name: 'Volver a intentar' })).toBeInTheDocument()
  }, 20000)
})