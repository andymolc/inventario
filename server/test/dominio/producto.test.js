import { describe, expect, it } from 'vitest';
import { Conflicto, ErrorValidacion } from '../../src/domain/errores.js';
import { MAX_ENTERO } from '../../src/domain/movimiento.js';
import { claveSku, mismoSku, normalizarSku, Producto } from '../../src/domain/producto.js';

const producto = (stock) => new Producto({ id: 1, sku: 'CAM-001', nombre: 'Camisa', categoriaId: 2, stock });

describe('SKU', () => {
  it('se normaliza quitando espacios y es único sin distinguir mayúsculas', () => {
    expect(normalizarSku('  CAM-001 ')).toBe('CAM-001');
    expect(claveSku(' Cam-001')).toBe('cam-001');
    expect(mismoSku('CAM-001', 'cam-001 ')).toBe(true);
    expect(mismoSku('CAM-001', 'CAM-002')).toBe(false);
  });
});

describe('Producto.nuevo', () => {
  it('normaliza y empieza con stock 0', () => {
    expect(Producto.nuevo({ sku: ' CAM-1 ', nombre: ' Camisa ', categoriaId: 2 })).toMatchObject({
      sku: 'CAM-1',
      nombre: 'Camisa',
      categoriaId: 2,
      stock: 0,
    });
  });

  it('exige SKU y nombre no vacíos', () => {
    expect(() => Producto.nuevo({ sku: '  ', nombre: 'X', categoriaId: 2 })).toThrow(ErrorValidacion);
    expect(() => Producto.nuevo({ sku: 'X', nombre: ' ', categoriaId: 2 })).toThrow(ErrorValidacion);
  });
});

describe('Producto.aplicarMovimiento: el stock nunca queda negativo', () => {
  it('una entrada suma', () => {
    const p = producto(0);
    expect(p.aplicarMovimiento('entrada', 10)).toBe(10);
    expect(p.stock).toBe(10);
  });

  it('una salida resta', () => {
    const p = producto(10);
    expect(p.aplicarMovimiento('salida', 4)).toBe(6);
  });

  it('una salida igual al stock lo deja en 0', () => {
    expect(producto(6).aplicarMovimiento('salida', 6)).toBe(0);
  });

  it('una salida mayor que el stock lanza STOCK_INSUFICIENTE y no cambia el stock', () => {
    const p = producto(6);
    let error;
    try {
      p.aplicarMovimiento('salida', 7);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(Conflicto);
    expect(error).toMatchObject({
      codigo: 'STOCK_INSUFICIENTE',
      message: 'Stock insuficiente: hay 6 disponibles y se pidió una salida de 7',
      detalles: { disponible: 6 },
    });
    expect(p.stock).toBe(6);
  });

  it('un stock que supera el máximo lanza VALOR_FUERA_DE_RANGO', () => {
    expect(() => producto(10).aplicarMovimiento('entrada', MAX_ENTERO)).toThrow(
      expect.objectContaining({ codigo: 'VALOR_FUERA_DE_RANGO', message: 'El stock resultante supera el máximo permitido' }),
    );
  });

  it.each([0, -1, 1.5, '5'])('rechaza una cantidad inválida (%j)', (cantidad) => {
    expect(() => producto(10).aplicarMovimiento('entrada', cantidad)).toThrow(ErrorValidacion);
  });

  it('rechaza un tipo inválido', () => {
    expect(() => producto(10).aplicarMovimiento('ajuste', 1)).toThrow(ErrorValidacion);
  });
});
