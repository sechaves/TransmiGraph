// ui/referenceStore.test.ts — Pruebas del flujo "Guardar como óptima" (Task 5.2).
//
// ENFOQUE (documentado): simular el trazado de líneas dentro del LineEditor en
// un test de componente es frágil (arrastres, reducer, historial). Por eso la
// LÓGICA de guardado vive en `guardarReferencia` (ui/referenceStore.ts) y se
// prueba aquí EN AISLAMIENTO, con redes de referencia construidas a mano sobre
// el Mapa_Bogotá real. El botón de GamePage solo invoca esta función, de modo
// que cubrir aquí la validación/persistencia cubre el comportamiento esencial.
//
// El grafo del mapa es COMPLETO (ver core/map.ts): `playerDistToType` es finito
// para un Pasajero cuando su Estación de origen está en ALGUNA Línea de la
// referencia (y esa Línea alcanza su Tipo destino). Así:
//   - Red COMPLETA  = una Línea que recorre TODAS las Estaciones → ningún
//     origen queda fuera y todos los Tipos son alcanzables.
//   - Red INCOMPLETA = una Línea con pocas Estaciones → la mayoría de orígenes
//     no están en ninguna Línea ⇒ `unreachablePassengers > 0`.

import { describe, expect, it, beforeEach, vi } from 'vitest'
import { loadMap, type GameMap } from '../core/map'
import type { Line } from '../core/expanded'
import bogotaMap from '../data/bogota.json'
import referenciaBogota from '../data/referencia-bogota.json'
import {
  cargarReferencia,
  guardarReferencia,
  REFERENCE_STORAGE_KEY,
  REFERENCE_FILE_NAME,
} from './referenceStore'

function cargarMapa(): GameMap {
  const result = loadMap(bogotaMap)
  if (!result.ok) throw new Error('El Mapa_Bogotá de prueba no cargó')
  return result.map
}

const map = cargarMapa()
const todosLosIds = [...map.stations.keys()]

/** Red COMPLETA: una Línea que recorre todas las Estaciones del mapa. */
const redCompleta: Line[] = [
  { id: 0, color: '#e6194b', stations: todosLosIds, closed: false },
]

/** Red INCOMPLETA: una Línea con solo dos Estaciones (deja orígenes sin ruta). */
const redIncompleta: Line[] = [
  { id: 0, color: '#e6194b', stations: todosLosIds.slice(0, 2), closed: false },
]

describe('guardarReferencia — red de referencia COMPLETA', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('persiste en localStorage con la clave dedicada y dispara la descarga', () => {
    const setItem = vi.spyOn(window.localStorage.__proto__, 'setItem')
    const descargar = vi.fn()

    const resultado = guardarReferencia(redCompleta, map, descargar)

    expect(resultado.ok).toBe(true)
    // Req 5.3: persiste en localStorage con la clave `transmigraph:referencia-bogota`.
    expect(setItem).toHaveBeenCalledWith(REFERENCE_STORAGE_KEY, expect.any(String))
    expect(window.localStorage.getItem(REFERENCE_STORAGE_KEY)).not.toBeNull()
    // Req 5.2, 5.3: dispara la descarga del JSON serializado.
    expect(descargar).toHaveBeenCalledTimes(1)
    expect(descargar).toHaveBeenCalledWith(REFERENCE_FILE_NAME, expect.any(String))
    // Req 5.4: el aviso de éxito menciona la ruta donde colocar el archivo.
    if (resultado.ok) expect(resultado.mensaje).toContain('src/data/referencia-bogota.json')
  })

  it('el JSON persistido es un Archivo_Referencia válido (version 1)', () => {
    guardarReferencia(redCompleta, map, vi.fn())
    const json = window.localStorage.getItem(REFERENCE_STORAGE_KEY)
    expect(json).not.toBeNull()
    const obj = JSON.parse(json as string) as { version: number }
    expect(obj.version).toBe(1)
  })
})

describe('guardarReferencia — red de referencia INCOMPLETA', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('NO persiste ni descarga y devuelve un aviso en español (Req 4.2)', () => {
    const setItem = vi.spyOn(window.localStorage.__proto__, 'setItem')
    const descargar = vi.fn()

    const resultado = guardarReferencia(redIncompleta, map, descargar)

    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.error).toMatch(/sin ruta/i)
    expect(setItem).not.toHaveBeenCalledWith(REFERENCE_STORAGE_KEY, expect.any(String))
    expect(window.localStorage.getItem(REFERENCE_STORAGE_KEY)).toBeNull()
    expect(descargar).not.toHaveBeenCalled()
  })
})

describe('descargarJson por defecto — stub de URL y del click', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('usa URL.createObjectURL y hace click en un <a download> con red completa', () => {
    const createObjectURL = vi.fn(() => 'blob:fake')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL })
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})

    // Usa la descarga por defecto (sin inyectar doble) para ejercitar el DOM.
    const resultado = guardarReferencia(redCompleta, map)

    expect(resultado.ok).toBe(true)
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)

    click.mockRestore()
    vi.unstubAllGlobals()
  })
})

// =============================================================================
// Task 6.2 — Carga de la Red_Referencia para la partida (`cargarReferencia`).
//
// `cargarReferencia` resuelve en este orden (design.md §4):
//   1. localStorage[REFERENCE_STORAGE_KEY] si parsea y tiene ≥ 1 Línea.
//   2. el Archivo_Referencia versionado (import estático).
//   3. `undefined` (⇒ modo clásico) cuando nada da Líneas útiles.
// NUNCA lanza: localStorage corrupto/ausente cae al estático y luego a
// `undefined`.
//
// NOTA (arreglo de pruebas): el Archivo_Referencia versionado YA NO es el
// placeholder vacío. Desde el commit 4fee479 ("datos: red de referencia de
// Bogotá, 10 troncales"), `src/data/referencia-bogota.json` contiene una red
// real con ≥ 1 Línea. Por tanto, cuando no hay nada útil en localStorage,
// `cargarReferencia` cae al import estático y devuelve ESA red (no `undefined`).
// Estas pruebas se alinean con ese dato ya versionado (Req 6.2, 6.4, 7.3).
// =============================================================================
describe('cargarReferencia — carga de la Red_Referencia para la partida', () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.restoreAllMocks()
  })

  it('con localStorage presente y válido (≥ 1 línea) devuelve esas líneas', () => {
    // Persistimos una referencia válida con una Línea (reutilizamos el flujo de
    // guardado sobre una red completa, que escribe en localStorage).
    const guardado = guardarReferencia(redCompleta, map, vi.fn())
    expect(guardado.ok).toBe(true)

    const lineas = cargarReferencia()
    expect(lineas).not.toBeUndefined()
    expect(lineas?.length).toBe(redCompleta.length)
    expect(lineas?.[0].stations).toEqual(redCompleta[0].stations)
  })

  it('con localStorage ausente cae al import estático (red versionada de Bogotá)', () => {
    // Sin nada en localStorage, el único origen es el Archivo_Referencia
    // versionado, que YA contiene la red real de Bogotá (≥ 1 Línea).
    expect(window.localStorage.getItem(REFERENCE_STORAGE_KEY)).toBeNull()
    const lineas = cargarReferencia()
    expect(lineas).not.toBeUndefined()
    expect(lineas?.length).toBe(referenciaBogota.lines.length)
  })

  it('con localStorage corrupto (JSON inválido) no lanza y cae al import estático', () => {
    window.localStorage.setItem(REFERENCE_STORAGE_KEY, '{ esto no es json }')
    expect(() => cargarReferencia()).not.toThrow()
    // Al no parsear localStorage, cae al estático (red versionada de Bogotá).
    const lineas = cargarReferencia()
    expect(lineas).not.toBeUndefined()
    expect(lineas?.length).toBe(referenciaBogota.lines.length)
  })

  it('con localStorage válido pero SIN líneas (lines: []) cae al import estático', () => {
    // localStorage con una referencia vacía no es útil (no tiene ≥ 1 Línea);
    // se cae al estático versionado, que SÍ trae la red real de Bogotá.
    window.localStorage.setItem(
      REFERENCE_STORAGE_KEY,
      JSON.stringify({ version: 1, lines: [] }),
    )
    const lineas = cargarReferencia()
    expect(lineas).not.toBeUndefined()
    expect(lineas?.length).toBe(referenciaBogota.lines.length)
  })
})
