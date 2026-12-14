// ui/useLineDraw.resolve.test.ts — Pruebas example-based de la resolución pura
// del gesto y del enganche tolerante (Task 1.3, feature partida-trazado).
//
// `classifyGrab`, `resolveEdits` y `nearestVisibleStation` son funciones puras,
// deterministas y sin DOM. Aquí se fija su contrato con ejemplos concretos
// (no PBT: es interacción de UI, no una propiedad universal — ver design.md).

import { describe, expect, it } from 'vitest'
import type { Line } from '../core/expanded'
import {
  classifyGrab,
  nearestVisibleStation,
  resolveEdits,
  RADIO_ENGANCHE,
  type GrabPoint,
  type VisibleStation,
} from './useLineDraw'

// Línea de prueba A(1)—B(2)—C(3)—D(4): 1 y 4 son Puntas; 2 y 3 interiores.
const line: Line = { id: 0, color: '#000', stations: [1, 2, 3, 4], closed: false }

describe('classifyGrab (Req 3)', () => {
  it('Estación suelta (no pertenece a ninguna Línea) → loose', () => {
    expect(classifyGrab(99, [line])).toEqual({ kind: 'loose', station: 99 })
    expect(classifyGrab(1, [])).toEqual({ kind: 'loose', station: 1 })
  })

  it('Punta head o tail → endpoint con su extremo agarrado', () => {
    // La Estación 1 es la cabeza (head); la 4 es la cola (tail). El extremo
    // agarrado se refleja en `end` para que el `extend` crezca desde esa punta.
    expect(classifyGrab(1, [line])).toEqual({ kind: 'endpoint', line: 0, station: 1, end: 'head' })
    expect(classifyGrab(4, [line])).toEqual({ kind: 'endpoint', line: 0, station: 4, end: 'tail' })
  })

  it('Estación interior → interior-station con su index', () => {
    expect(classifyGrab(2, [line])).toEqual({
      kind: 'interior-station',
      line: 0,
      station: 2,
      index: 1,
    })
    expect(classifyGrab(3, [line])).toEqual({
      kind: 'interior-station',
      line: 0,
      station: 3,
      index: 2,
    })
  })

  it('ante varias Líneas con la Estación, desempata por menor line.id', () => {
    const l5: Line = { id: 5, color: '#111', stations: [2, 9], closed: false }
    const l1: Line = { id: 1, color: '#222', stations: [8, 2], closed: false }
    // La Estación 2 es Punta (tail) en l5 y Punta (tail) en l1 → gana line.id 1.
    expect(classifyGrab(2, [l5, l1])).toEqual({
      kind: 'endpoint',
      line: 1,
      station: 2,
      end: 'tail',
    })
  })

  // Fase 2 (edicion-partida): en una Estación de cruce, la Línea SELECCIONADA
  // (`preferLineId`) gana el desempate, no la de menor id.
  it('en estación de cruce, la Línea seleccionada (preferLineId) gana el desempate', () => {
    const l1: Line = { id: 1, color: '#111', stations: [8, 2], closed: false }
    const l5: Line = { id: 5, color: '#222', stations: [2, 9], closed: false }
    // Sin selección → gana el menor id (1).
    expect(classifyGrab(2, [l1, l5])).toEqual({
      kind: 'endpoint',
      line: 1,
      station: 2,
      end: 'tail',
    })
    // Con la 5 seleccionada → opera sobre la 5 (la Estación 2 es su cabeza).
    expect(classifyGrab(2, [l1, l5], 5)).toEqual({
      kind: 'endpoint',
      line: 5,
      station: 2,
      end: 'head',
    })
  })

  it('si la Línea seleccionada NO pasa por la Estación, cae al menor id por defecto', () => {
    const l1: Line = { id: 1, color: '#111', stations: [8, 2], closed: false }
    const l5: Line = { id: 5, color: '#222', stations: [2, 9], closed: false }
    // La Línea 7 no existe/ no pasa por 2 → desempate por menor id (1).
    expect(classifyGrab(2, [l1, l5], 7)).toEqual({
      kind: 'endpoint',
      line: 1,
      station: 2,
      end: 'tail',
    })
  })
})

describe('resolveEdits — loose → create (Req 3.3, 4.1, 4.2)', () => {
  it('loose + [B] → un único create [A,B]', () => {
    const grab: GrabPoint = { kind: 'loose', station: 1 }
    expect(resolveEdits(grab, [2], [])).toEqual([{ type: 'create', stations: [1, 2] }])
  })

  it('loose + [B,C,D] → un único create [A,B,C,D] (encadenado)', () => {
    const grab: GrabPoint = { kind: 'loose', station: 1 }
    expect(resolveEdits(grab, [2, 3, 4], [])).toEqual([
      { type: 'create', stations: [1, 2, 3, 4] },
    ])
  })

  it('loose con chain vacío → sin edit (cancelación, mínimo no alcanzado)', () => {
    const grab: GrabPoint = { kind: 'loose', station: 1 }
    expect(resolveEdits(grab, [], [])).toEqual([])
  })
})

describe('resolveEdits — endpoint → extend en orden (Req 1.1, 4.3)', () => {
  it('endpoint (tail) + [E,F] → extend E luego extend F, en orden y por la cola', () => {
    const grab: GrabPoint = { kind: 'endpoint', line: 0, station: 4, end: 'tail' }
    expect(resolveEdits(grab, [5, 6], [line])).toEqual([
      { type: 'extend', line: 0, station: 5, end: 'tail' },
      { type: 'extend', line: 0, station: 6, end: 'tail' },
    ])
  })

  it('endpoint (head) propaga end: head para crecer desde la cabeza (bug "borde opuesto")', () => {
    const grab: GrabPoint = { kind: 'endpoint', line: 0, station: 1, end: 'head' }
    expect(resolveEdits(grab, [9], [line])).toEqual([
      { type: 'extend', line: 0, station: 9, end: 'head' },
    ])
  })

  it('no duplica Estaciones ya presentes en la Línea (Req 2.5, 4.4)', () => {
    const grab: GrabPoint = { kind: 'endpoint', line: 0, station: 4, end: 'tail' }
    // 3 ya está en la Línea; 5 es nueva → solo extend 5.
    expect(resolveEdits(grab, [3, 5], [line])).toEqual([
      { type: 'extend', line: 0, station: 5, end: 'tail' },
    ])
  })

  it('chain vacío → sin edit (cancelación)', () => {
    const grab: GrabPoint = { kind: 'endpoint', line: 0, station: 4, end: 'tail' }
    expect(resolveEdits(grab, [], [line])).toEqual([])
  })
})

// K8 (mejoras-core, Req 8.1-8.3): interior-station y segment ya NO insertan;
// se tratan como `loose` y emiten UN `create { stations: [origen, ...chain] }`.
// Para segment el origen es el extremo derecho del Tramo (`grab.b`); para
// interior-station es la propia Estación agarrada.
describe('resolveEdits — segment / interior-station → un create (K8, Req 8.1-8.3)', () => {
  it('segment {a,b} + [X] → create [b, X]', () => {
    const grab: GrabPoint = { kind: 'segment', line: 0, a: 2, b: 3, index: 2 }
    expect(resolveEdits(grab, [7], [line])).toEqual([{ type: 'create', stations: [3, 7] }])
  })

  it('interior-station {station:s} + [X] → create [s, X]', () => {
    const grab: GrabPoint = { kind: 'interior-station', line: 0, station: 2, index: 1 }
    expect(resolveEdits(grab, [7], [line])).toEqual([{ type: 'create', stations: [2, 7] }])
  })

  it('segment + chain largo → create con toda la cadena (encadenado)', () => {
    const grab: GrabPoint = { kind: 'segment', line: 0, a: 2, b: 3, index: 2 }
    expect(resolveEdits(grab, [7, 8, 9], [line])).toEqual([
      { type: 'create', stations: [3, 7, 8, 9] },
    ])
  })

  it('interior-station + chain largo → create con toda la cadena', () => {
    const grab: GrabPoint = { kind: 'interior-station', line: 0, station: 2, index: 1 }
    expect(resolveEdits(grab, [7, 8], [line])).toEqual([
      { type: 'create', stations: [2, 7, 8] },
    ])
  })

  it('chain vacío → sin edit (mínimo de 2 no alcanzado)', () => {
    const grabSeg: GrabPoint = { kind: 'segment', line: 0, a: 2, b: 3, index: 2 }
    expect(resolveEdits(grabSeg, [], [line])).toEqual([])
    const grabInt: GrabPoint = { kind: 'interior-station', line: 0, station: 2, index: 1 }
    expect(resolveEdits(grabInt, [], [line])).toEqual([])
  })

  it('nunca emite un edit de tipo insert', () => {
    const grabSeg: GrabPoint = { kind: 'segment', line: 0, a: 2, b: 3, index: 2 }
    const grabInt: GrabPoint = { kind: 'interior-station', line: 0, station: 2, index: 1 }
    for (const edits of [resolveEdits(grabSeg, [7, 8], [line]), resolveEdits(grabInt, [7], [line])]) {
      for (const e of edits) expect(e.type).not.toBe('insert')
    }
  })
})

describe('nearestVisibleStation — enganche tolerante (Req 6.1, 6.4, 6.5)', () => {
  const stations: VisibleStation[] = [
    { id: 1, x: 0, y: 0 },
    { id: 2, x: 100, y: 0 },
    { id: 3, x: 200, y: 0 },
  ]

  it('dentro del Radio engancha la Estación más cercana', () => {
    expect(nearestVisibleStation({ x: 5, y: 0 }, stations)).toBe(1)
    expect(nearestVisibleStation({ x: 90, y: 0 }, stations)).toBe(2)
  })

  it('fuera del Radio de toda Estación → null', () => {
    expect(nearestVisibleStation({ x: 50, y: 0 }, stations)).toBeNull()
    expect(nearestVisibleStation({ x: 0, y: RADIO_ENGANCHE + 1 }, stations)).toBeNull()
  })

  it('justo en el borde del Radio engancha (≤ radio)', () => {
    expect(nearestVisibleStation({ x: RADIO_ENGANCHE, y: 0 }, stations)).toBe(1)
  })

  it('a igual distancia, desempate determinista por menor id', () => {
    const tie: VisibleStation[] = [
      { id: 7, x: -10, y: 0 },
      { id: 3, x: 10, y: 0 },
    ]
    // El cursor (0,0) equidista de ambas → gana el menor id (3).
    expect(nearestVisibleStation({ x: 0, y: 0 }, tie)).toBe(3)
  })

  it('solo considera las Estaciones visibles pasadas (lista vacía → null)', () => {
    expect(nearestVisibleStation({ x: 0, y: 0 }, [])).toBeNull()
  })
})
