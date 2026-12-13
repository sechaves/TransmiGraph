// core/reference.test.ts — Pruebas unitarias del Módulo_Referencia (Task 1.3).
//
// Cubre el parseo de entradas inválidas (JSON mal formado, campos faltantes,
// tipos erróneos) que deben devolver `{ ok: false }` SIN lanzar excepción
// (Req 6.4), y verifica que `serializeReference` produce UTF-8 SIN BOM: el
// string resultante no empieza con `\uFEFF` (Req 6.1).

import { describe, expect, it } from 'vitest';
import type { Line } from './expanded';
import { parseReference, serializeReference } from './reference';

const sampleLines: Line[] = [
  { id: 0, color: '#e6194b', stations: [3, 7, 12, 20], closed: false },
  { id: 1, color: '#3cb44b', stations: [1, 2], closed: true },
];

describe('parseReference — entradas inválidas devuelven {ok:false} sin excepción', () => {
  it('JSON mal formado', () => {
    const result = parseReference('{ esto no es json');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(typeof result.error).toBe('string');
  });

  it('no es un objeto (JSON válido pero número)', () => {
    expect(parseReference('42').ok).toBe(false);
  });

  it('no es un objeto (null)', () => {
    expect(parseReference(null).ok).toBe(false);
  });

  it('no es un objeto (arreglo)', () => {
    expect(parseReference('[]').ok).toBe(false);
  });

  it('falta "version"', () => {
    expect(parseReference({ lines: [] }).ok).toBe(false);
  });

  it('"version" distinta de 1', () => {
    expect(parseReference({ version: 2, lines: [] }).ok).toBe(false);
  });

  it('falta "lines"', () => {
    expect(parseReference({ version: 1 }).ok).toBe(false);
  });

  it('"lines" no es un arreglo', () => {
    expect(parseReference({ version: 1, lines: 'nope' }).ok).toBe(false);
  });

  it('Line con "id" no numérico', () => {
    const bad = { version: 1, lines: [{ id: 'x', color: '#000', stations: [1], closed: false }] };
    expect(parseReference(bad).ok).toBe(false);
  });

  it('Line con "color" no cadena', () => {
    const bad = { version: 1, lines: [{ id: 0, color: 123, stations: [1], closed: false }] };
    expect(parseReference(bad).ok).toBe(false);
  });

  it('Line con "stations" no arreglo', () => {
    const bad = { version: 1, lines: [{ id: 0, color: '#000', stations: 'x', closed: false }] };
    expect(parseReference(bad).ok).toBe(false);
  });

  it('Line con "stations" con elemento no numérico', () => {
    const bad = { version: 1, lines: [{ id: 0, color: '#000', stations: [1, 'a', 3], closed: false }] };
    expect(parseReference(bad).ok).toBe(false);
  });

  it('Line con "closed" no booleano', () => {
    const bad = { version: 1, lines: [{ id: 0, color: '#000', stations: [1], closed: 'si' }] };
    expect(parseReference(bad).ok).toBe(false);
  });

  it('Line con campo faltante (sin "closed")', () => {
    const bad = { version: 1, lines: [{ id: 0, color: '#000', stations: [1] }] };
    expect(parseReference(bad).ok).toBe(false);
  });
});

describe('parseReference — entradas válidas', () => {
  it('acepta un objeto ya parseado con Líneas bien formadas', () => {
    const result = parseReference({ version: 1, lines: sampleLines });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.lines).toStrictEqual(sampleLines);
  });

  it('acepta el texto JSON producido por serializeReference', () => {
    const result = parseReference(serializeReference(sampleLines));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.lines).toStrictEqual(sampleLines);
  });

  it('acepta una referencia con cero Líneas', () => {
    const result = parseReference({ version: 1, lines: [] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.lines).toStrictEqual([]);
  });
});

describe('serializeReference — UTF-8 sin BOM', () => {
  it('el texto serializado no empieza con BOM (\\uFEFF)', () => {
    const text = serializeReference(sampleLines);
    expect(text.charCodeAt(0)).not.toBe(0xfeff);
    expect(text.startsWith('\uFEFF')).toBe(false);
  });

  it('el texto serializado empieza por "{" (objeto JSON directo)', () => {
    const text = serializeReference(sampleLines);
    expect(text.trimStart().startsWith('{')).toBe(true);
  });

  it('serializa el envoltorio { version: 1, lines }', () => {
    const text = serializeReference(sampleLines);
    const obj = JSON.parse(text) as { version: number; lines: Line[] };
    expect(obj.version).toBe(1);
    expect(obj.lines).toStrictEqual(sampleLines);
  });
});
