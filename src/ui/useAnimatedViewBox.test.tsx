// ui/useAnimatedViewBox.test.tsx — Pruebas RTL/humo del hook useAnimatedViewBox
// con rAF CONTROLADO (Task 3.4 de partida-ajustes).
//
// Feature: partida-ajustes. Requisitos cubiertos: 2.1, 2.3, 2.6.
//
// `useAnimatedViewBox` (ver `./useAnimatedViewBox.ts`) interpola el viewBox
// mostrado hacia el objetivo con duración fija de DURATION_MS (6000 ms, elevada
// en mejoras-visual S8, Req 8.3) vía rAF. Lo probamos
// DIRECTAMENTE con un arnés de rAF fiel al navegador (mismo patrón que
// `useBusInterpolation.test.tsx`): cola por id, `cancelAnimationFrame(id)` retira
// por id (para el cleanup), y `fireFrame(delta)` ejecuta los callbacks en cola
// con un `performance.now()` avanzado por el mismo delta dentro de `act(...)`.
//
// Casos:
//   - Primer render devuelve EXACTAMENTE el objetivo, sin interpolar (Req 2.6).
//   - Al cambiar el objetivo, los valores intermedios caen ENTRE origen y
//     objetivo y, al pasar DURATION_MS, convergen al objetivo exacto (Req 2.1, 2.3).
//   - Sin rAF (jsdom por defecto no lo trae) fija el objetivo de inmediato.
//   - La duración de la interpolación es 6000 ms (mejoras-visual S8, Req 8.3).

import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAnimatedViewBox } from './useAnimatedViewBox'

// Duración fija de la interpolación (debe coincidir con `DURATION_MS` del hook).
// mejoras-visual S8 (Req 8.3) la elevó de 500 ms a 6000 ms.
const DURATION_MS = 6000

function parse(viewBox: string): [number, number, number, number] {
  const p = viewBox.trim().split(/\s+/).map(Number)
  return [p[0], p[1], p[2], p[3]]
}

function between(lo: number, hi: number, v: number): boolean {
  const min = Math.min(lo, hi)
  const max = Math.max(lo, hi)
  return v >= min - 1e-6 && v <= max + 1e-6
}

describe('useAnimatedViewBox (Task 3.4): interpolación con rAF controlado', () => {
  let scheduled: Map<number, FrameRequestCallback>
  let nextId: number
  let nowMs: number

  beforeEach(() => {
    scheduled = new Map()
    nextId = 0
    nowMs = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback): number => {
      const id = ++nextId
      scheduled.set(id, cb)
      return id
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number): void => {
      scheduled.delete(id)
    })
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function fireFrame(deltaMs: number): void {
    if (scheduled.size === 0) return
    const batch = Array.from(scheduled.values())
    scheduled.clear()
    nowMs += deltaMs
    act(() => {
      for (const cb of batch) cb(nowMs)
    })
  }

  it('el primer render devuelve EXACTAMENTE el objetivo, sin interpolar (Req 2.6)', () => {
    const { result } = renderHook(() => useAnimatedViewBox('0 0 100 100'))
    expect(result.current).toBe('0 0 100 100')
  })

  it('al cambiar el objetivo interpola valores intermedios ENTRE origen y objetivo y converge al objetivo exacto (Req 2.1, 2.3)', () => {
    const from = '0 0 100 100'
    const to = '-50 -50 200 200'
    const { result, rerender } = renderHook(
      ({ target }: { target: string }) => useAnimatedViewBox(target),
      { initialProps: { target: from } },
    )

    // Arranca en el origen (primer render, sin interpolar).
    expect(result.current).toBe(from)

    // Cambia el objetivo: el efecto agenda el primer frame de rAF.
    rerender({ target: to })

    const [f0, f1, f2, f3] = parse(from)
    const [t0, t1, t2, t3] = parse(to)

    // Un frame a media duración (DURATION_MS / 2): valores intermedios ACOTADOS
    // entre origen y objetivo, y DISTINTOS de ambos (hay interpolación real).
    fireFrame(DURATION_MS / 2)
    const mid = parse(result.current)
    expect(between(f0, t0, mid[0])).toBe(true)
    expect(between(f1, t1, mid[1])).toBe(true)
    expect(between(f2, t2, mid[2])).toBe(true)
    expect(between(f3, t3, mid[3])).toBe(true)
    // A la mitad del tiempo, el punto medio aproximado (interpolación lineal).
    expect(mid[0]).toBeCloseTo((f0 + t0) / 2, 6)
    expect(mid[2]).toBeCloseTo((f2 + t2) / 2, 6)

    // Al superar DURATION_MS totales, fija EXACTAMENTE el objetivo y se detiene.
    fireFrame(DURATION_MS / 2 + 100) // acumulado > DURATION_MS
    expect(result.current).toBe(to)

    // Sin más frames en cola: la animación terminó (no deja el rAF colgado).
    expect(scheduled.size).toBe(0)
  })

  it('la duración de la interpolación es 6000 ms: converge tras 6000 ms y no antes (mejoras-visual S8, Req 8.3)', () => {
    const from = '0 0 100 100'
    const to = '0 0 200 200'
    const { result, rerender } = renderHook(
      ({ target }: { target: string }) => useAnimatedViewBox(target),
      { initialProps: { target: from } },
    )
    rerender({ target: to })

    // Un frame justo por debajo de la duración (5999 ms): AÚN no converge (sigue
    // interpolando), lo que descarta duraciones menores como 500 ms.
    fireFrame(DURATION_MS - 1)
    expect(result.current).not.toBe(to)

    // Al cruzar los 6000 ms totales, fija EXACTAMENTE el objetivo.
    fireFrame(2)
    expect(result.current).toBe(to)
  })

  it('sin requestAnimationFrame fija el objetivo de inmediato', () => {
    // Elimina rAF para simular un entorno sin animación (degradación elegante).
    vi.stubGlobal('requestAnimationFrame', undefined)
    vi.stubGlobal('cancelAnimationFrame', undefined)

    const { result, rerender } = renderHook(
      ({ target }: { target: string }) => useAnimatedViewBox(target),
      { initialProps: { target: '0 0 100 100' } },
    )
    expect(result.current).toBe('0 0 100 100')

    act(() => {
      rerender({ target: '-50 -50 200 200' })
    })
    // Sin rAF, el objetivo se fija sin interpolación.
    expect(result.current).toBe('-50 -50 200 200')
  })
})
