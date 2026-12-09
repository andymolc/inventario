import { describe, expect, it } from 'vitest';
import { ErrorValidacion } from '../../src/domain/errores.js';
import { MAX_ENTERO } from '../../src/domain/movimiento.js';
import { Producto } from '../../src/domain/producto.js';
import {
  compararUrgencia,
  faltantes,
  minimoValido,
  normalizarStockMinimo,
  ordenarPorUrgencia,
  porReabastecer,
} from '../../src/domain/reabastecimiento.js';

const p = (sku, stock, stockMinimo) => ({ sku, stock, stockMinimo });

describe('producto por reabastecer', () => {
  it('sin mínimo nunca está por reabastecer, aunque tenga stock 0', () => {
    expect(porReabastecer(p('CAM-001', 0, null))).toBe(false);
    expect(faltantes(p('CAM-001', 0, null))).toBe(0);
  });

  it('stock por debajo del mínimo: está, con las unidades faltantes', () => {
    expect(porReabastecer(p('ZAP-001', 3, 10))).toBe(true);
    expect(faltantes(p('ZAP-001', 3, 10))).toBe(7);
  });

  it('stock igual al mínimo: está, con 0 faltantes', () => {
    expect(porReabastecer(p('ZAP-002', 5, 5))).toBe(true);
    expect(faltantes(p('ZAP-002', 5, 5))).toBe(0);
  });

  it('stock por encima del mínimo: no está', () => {
    expect(porReabastecer(p('ZAP-003', 6, 5))).toBe(false);
  });

  it('mínimo 0: solo con stock 0', () => {
    expect(porReabastecer(p('SOM-001', 1, 0))).toBe(false);
    expect(porReabastecer(p('SOM-001', 0, 0))).toBe(true);
  });
});

describe('orden por urgencia', () => {
  it('ordena por cobertura: A-1 (0/5), B-1 (2/10), C-1 (9/10)', () => {
    const lista = ordenarPorUrgencia([p('C-1', 9, 10), p('A-1', 0, 5), p('B-1', 2, 10)]);
    expect(lista.map((x) => x.sku)).toEqual(['A-1', 'B-1', 'C-1']);
    expect(lista.map((x) => x.faltantes)).toEqual([5, 8, 1]);
  });

  it('a igual cobertura, primero el que más unidades necesita', () => {
    expect(ordenarPorUrgencia([p('D-1', 0, 3), p('E-1', 0, 20)]).map((x) => x.sku)).toEqual(['E-1', 'D-1']);
    expect(ordenarPorUrgencia([p('F-1', 1, 2), p('G-1', 5, 10)]).map((x) => x.sku)).toEqual(['G-1', 'F-1']);
  });

  it('con la misma cobertura y faltantes, por SKU', () => {
    expect(ordenarPorUrgencia([p('Z-1', 0, 4), p('M-1', 0, 4)]).map((x) => x.sku)).toEqual(['M-1', 'Z-1']);
  });

  it('el mínimo 0 con stock 0 va con los de stock 0', () => {
    expect(ordenarPorUrgencia([p('B-1', 1, 10), p('S-0', 0, 0)]).map((x) => x.sku)).toEqual(['S-0', 'B-1']);
  });

  it('excluye los que no están por reabastecer', () => {
    expect(ordenarPorUrgencia([p('A-1', 6, 5), p('B-1', 0, null), p('C-1', 5, 5)]).map((x) => x.sku)).toEqual(['C-1']);
  });

  it('compara valores grandes sin perder precisión', () => {
    const a = p('A', MAX_ENTERO - 1, MAX_ENTERO);
    const b = p('B', MAX_ENTERO - 2, MAX_ENTERO);
    expect(compararUrgencia(a, b)).toBeGreaterThan(0);
  });
});

describe('stock mínimo válido', () => {
  it('acepta enteros >= 0 como número o texto', () => {
    expect(minimoValido(0)).toBe(0);
    expect(minimoValido(' 8 ')).toBe(8);
    expect(normalizarStockMinimo(null)).toBeNull();
    expect(normalizarStockMinimo(undefined)).toBeNull();
  });

  it.each([-1, 2.5, 'diez', '', '-3', MAX_ENTERO + 1])('rechaza %j', (valor) => {
    expect(minimoValido(valor)).toBeNull();
    expect(() => normalizarStockMinimo(valor)).toThrow(ErrorValidacion);
  });
});

describe('Producto con stock mínimo', () => {
  it('un producto nuevo con mínimo 8 queda por reabastecer, con stock 0', () => {
    const producto = Producto.nuevo({ sku: 'CAM-002', nombre: 'Camisa', categoriaId: 2, stockMinimo: 8 });
    expect(producto).toMatchObject({ stock: 0, stockMinimo: 8, porReabastecer: true });
  });

  it('sin mínimo queda null', () => {
    expect(Producto.nuevo({ sku: 'CAM-003', nombre: 'Camisa', categoriaId: 2 }).stockMinimo).toBeNull();
  });

  it('fijar el mínimo no cambia el stock', () => {
    const producto = new Producto({ id: 1, sku: 'CAM-001', nombre: 'Camisa', categoriaId: 2, stock: 4 });
    producto.fijarStockMinimo(10);
    expect(producto).toMatchObject({ stock: 4, stockMinimo: 10, porReabastecer: true });
    producto.fijarStockMinimo(null);
    expect(producto).toMatchObject({ stock: 4, stockMinimo: null, porReabastecer: false });
  });

  it('un mínimo inválido se rechaza y el anterior queda igual', () => {
    const producto = new Producto({ id: 1, sku: 'CAM-001', nombre: 'Camisa', categoriaId: 2, stock: 4, stockMinimo: 5 });
    expect(() => producto.fijarStockMinimo(-1)).toThrow(ErrorValidacion);
    expect(producto.stockMinimo).toBe(5);
  });

  it('una salida que deja el stock en el mínimo lo pone por reabastecer', () => {
    const producto = new Producto({ id: 1, sku: 'SOM-001', nombre: 'Sombrero', categoriaId: 5, stock: 2, stockMinimo: 0 });
    producto.aplicarMovimiento('salida', 2);
    expect(producto.porReabastecer).toBe(true);
  });

  it('el JSON incluye stockMinimo y porReabastecer', () => {
    const producto = new Producto({ id: 1, sku: 'ZAP-001', nombre: 'Zapato', categoriaId: 4, stock: 3, stockMinimo: 10 });
    expect(JSON.parse(JSON.stringify(producto))).toMatchObject({ stockMinimo: 10, porReabastecer: true });
  });
});
