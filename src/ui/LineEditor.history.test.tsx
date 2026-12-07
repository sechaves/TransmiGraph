// ui/LineEditor.history.test.tsx — Pruebas RTL de Deshacer/Rehacer (Task 8.3,
// Req 8.1, 8.2, 8.3, 8.4, 8.5).
//
// Verifican la integración del Historial_de_Edición en el Line_Editor:
//   - Tras crear una Línea y Deshacer (botón o Ctrl+Z), la Línea desaparece de
//     "Líneas trazadas" (Req 8.1).
//   - Tras Rehacer, la Línea reaparece (Req 8.2).
//   - Una edición nueva tras deshacer deja Rehacer deshabilitado (Req 8.5).
//   - Botones en los límites: Deshacer/Rehacer arrancan deshabilitados (8.3, 8.4).
//   - Ctrl+Z con el foco en un input NO deshace (no pisa el deshacer del texto).
//
// Se traza por Modo_Clic (clics + "Crear línea") para no depender de la
// geometría del Arrastre; el Historial captura el estado de Líneas sea cual sea
// la vía de edición.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import testMap from '../data/test-map.json'
import { LineEditor } from './LineEditor'

afterEach(cleanup)

function loadTestMap(): GameMap {
  const result = loadMap(testMap)
  if (!result.ok) throw new Error(`Mapa_Prueba inválido: ${result.error.message}`)
  return result.map
}

function clickStation(id: number): void {
  fireEvent.click(screen.getByLabelText(new RegExp(`^Estación ${id} `)))
}

function lineCount(): number {
  const list = screen.getByLabelText('Líneas trazadas')
  return within(list).queryAllByText(/^Línea #/).length
}

/** Traza una Línea válida por Modo_Clic entre dos estaciones distintas. */
function createLine(a: number, b: number): void {
  clickStation(a)
  clickStation(b)
  fireEvent.click(screen.getByText('Crear línea'))
}

function undoButton(): HTMLButtonElement {
  return screen.getByLabelText('Deshacer edición de líneas') as HTMLButtonElement
}

function redoButton(): HTMLButtonElement {
  return screen.getByLabelText('Rehacer edición de líneas') as HTMLButtonElement
}

describe('LineEditor · Deshacer/Rehacer (Task 8.3)', () => {
  it('los botones arrancan deshabilitados sin historial (Req 8.3, 8.4)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)
    expect(undoButton()).toBeDisabled()
    expect(redoButton()).toBeDisabled()
  })

  it('crear una Línea y Deshacer (botón) la quita; Rehacer la repone (Req 8.1, 8.2)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    createLine(0, 1)
    expect(lineCount()).toBe(1)

    // Deshacer: la Línea desaparece (Req 8.1).
    expect(undoButton()).toBeEnabled()
    fireEvent.click(undoButton())
    expect(lineCount()).toBe(0)

    // Rehacer: la Línea reaparece (Req 8.2).
    expect(redoButton()).toBeEnabled()
    fireEvent.click(redoButton())
    expect(lineCount()).toBe(1)
  })

  it('Ctrl+Z deshace y Ctrl+Y rehace (Req 8.1, 8.2)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    createLine(0, 1)
    expect(lineCount()).toBe(1)

    // Ctrl+Z sobre el documento (foco fuera de inputs) → deshacer.
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(lineCount()).toBe(0)

    // Ctrl+Y → rehacer.
    fireEvent.keyDown(window, { key: 'y', ctrlKey: true })
    expect(lineCount()).toBe(1)
  })

  it('una edición nueva tras deshacer deja Rehacer deshabilitado (Req 8.5)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    createLine(0, 1)
    fireEvent.click(undoButton()) // deshace: hay algo que rehacer
    expect(redoButton()).toBeEnabled()

    // Nueva edición: descarta la pila de rehacer (Req 8.5).
    createLine(1, 2)
    expect(lineCount()).toBe(1)
    expect(redoButton()).toBeDisabled()
  })

  it('Ctrl+Z con el foco en un input NO deshace (no pisa el texto)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    createLine(0, 1)
    expect(lineCount()).toBe(1)

    // El evento de teclado nace de un input (campo Semilla): se ignora.
    const seedInput = screen.getByLabelText('Semilla de evaluación')
    fireEvent.keyDown(seedInput, { key: 'z', ctrlKey: true })
    expect(lineCount()).toBe(1)
  })

  it('Deshacer en el límite es no-op (Req 8.3)', () => {
    const map = loadTestMap()
    render(<LineEditor map={map} />)

    createLine(0, 1)
    fireEvent.click(undoButton())
    expect(lineCount()).toBe(0)
    // Un segundo deshacer no rompe ni cambia nada (botón ya deshabilitado).
    expect(undoButton()).toBeDisabled()
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(lineCount()).toBe(0)
  })
})
