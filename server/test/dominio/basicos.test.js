// Tests del dominio: sin base de datos ni HTTP.
import { describe, expect, it } from 'vitest';
import { Conflicto, conflicto, ErrorDominio, ErrorValidacion, invalido, NoEncontrado, noEncontrado, validacion } from '../../src/domain/errores.js';
import { esFechaReal, esFutura } from '../../src/domain/fecha.js';
import { cantidadValida, delta, MAX_ENTERO, TIPOS } from '../../src/domain/movimiento.js';

describe('errores del dominio', () => {
  it('llevan código, mensaje, detalles y tipo', () => {
    const e = conflicto('STOCK_INSUFICIENTE', 'Sin stock', { disponible: 2 });
    expect(e).toBeInstanceOf(Conflicto);
    expect(e).toBeInstanceOf(ErrorDominio);
    expect(e).toMatchObject({ codigo: 'STOCK_INSUFICIENTE', message: 'Sin stock', detalles: { disponible: 2 } });
    expect(validacion('x')).toBeInstanceOf(ErrorValidacion);
    expect(validacion('x').codigo).toBe('VALIDACION');
    expect(invalido('FORMATO_NO_SOPORTADO', 'x')).toMatchObject({ codigo: 'FORMATO_NO_SOPORTADO' });
    expect(noEncontrado('No existe')).toBeInstanceOf(NoEncontrado);
    expect(noEncontrado('No existe').codigo).toBe('NO_ENCONTRADO');
  });
});

describe('movimiento', () => {
  it('tipos válidos', () => {
    expect(TIPOS).toEqual(['entrada', 'salida']);
  });

  it.each([
    [10, 10],
    ['10', 10],
    [' 7 ', 7],
    [MAX_ENTERO, MAX_ENTERO],
  ])('cantidad válida %j → %j', (valor, esperado) => {
    expect(cantidadValida(valor)).toBe(esperado);
  });

  it.each([0, -1, 1.5, '1.5', '-2', 'abc', '', null, undefined, MAX_ENTERO + 1])('cantidad inválida %j', (valor) => {
    expect(cantidadValida(valor)).toBeNull();
  });

  it('delta suma las entradas y resta las salidas', () => {
    expect(delta('entrada', 5)).toBe(5);
    expect(delta('salida', 5)).toBe(-5);
    expect(() => delta('ajuste', 5)).toThrow(ErrorValidacion);
  });
});

describe('fecha', () => {
  it.each(['2026-12-08', '2024-02-29'])('fecha real %s', (f) => expect(esFechaReal(f)).toBe(true));
  it.each(['2026-02-30', '08/12/2026', 'ayer', '', null])('fecha no real %j', (f) => expect(esFechaReal(f)).toBe(false));

  it('es futura si es posterior a hoy', () => {
    expect(esFutura('2026-12-09', '2026-12-08')).toBe(true);
    expect(esFutura('2026-12-08', '2026-12-08')).toBe(false);
    expect(esFutura('2026-11-30', '2026-12-08')).toBe(false);
  });
});
