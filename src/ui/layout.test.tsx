// ui/layout.test.tsx — Prueba de layout escritorio/laptop (Task 10.2, Req 10.1-10.4).
//
// Verifica que, montado el Line_Editor sobre el Mapa_Prueba, los controles clave
// del Modo_Juego siguen PRESENTES y accesibles: la Semilla de evaluación, la
// Etapa mostrada, el botón Evaluar y la tira "Líneas trazadas". Esto cubre el
// contrato de Req 10.1/10.2/10.4 (los controles de trazar/evaluar/semilla/etapa
// permanecen accesibles en el rango de laptop) a nivel de estructura del DOM.
//
// LIMITACIÓN de jsdom: jsdom NO ejecuta un motor de layout real (no calcula
// cajas, no aplica CSS Flex/Grid ni resuelve `getBoundingClientRect` con
// medidas verdaderas). Por eso esta prueba NO puede comprobar "sin
// solapamientos" ni proporciones de píxeles (Req 10.1/10.3 en su parte
// geométrica); eso se valida manualmente en la demo. Aquí nos limitamos a
// garantizar que los controles existen y son localizables por sus etiquetas
// accesibles, que es lo que el layout debe mantener visible al redimensionar.

import { cleanup, render, screen } from '@testing-library/react'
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

describe('Layout escritorio/laptop (Task 10.2, Req 10)', () => {
  it(
    'mantiene accesibles los controles clave del Modo_Juego',
    () => {
      const map = loadTestMap()
      render(<LineEditor map={map} />)

      // Req 10.2: Semilla y Etapa accesibles por su etiqueta.
      expect(screen.getByLabelText('Semilla de evaluación')).toBeInTheDocument()
      expect(screen.getByLabelText('Etapa mostrada')).toBeInTheDocument()

      // Req 10.2: control de Evaluar accesible.
      expect(screen.getByRole('button', { name: 'Evaluar' })).toBeInTheDocument()

      // Req 10.1: la tira de líneas está presente (banda inferior del layout).
      expect(screen.getByLabelText('Líneas trazadas')).toBeInTheDocument()
    },
    15000,
  )
})
