// Validación de cargas sin base de datos.
import { describe, expect, it } from 'vitest';
import { clavesDeCarga, validarFilasCarga } from '../../src/domain/carga.js';
import { MAX_ENTERO } from '../../src/domain/movimiento.js';

const productos = (lista) => new Map(lista.map((p) => [p.sku.toLowerCase(), p]));
const CAMISA = { id: 1, sku: 'CAM-001', nombre: 'Camisa', stock: 5 };
const ZAPATO = { id: 2, sku: 'ZAP-001', nombre: 'Zapato', stock: 0 };
const base = productos([CAMISA, ZAPATO]);
const fila = (n, sku, cantidad) => ({ fila: n, sku, cantidad });
const validar = (tipo, filas, productosPorSku = base) => validarFilasCarga({ tipo, filas, productosPorSku });

describe('clavesDeCarga', () => {
  it('normaliza, quita vacíos y repetidos', () => {
    expect(clavesDeCarga([fila(2, ' CAM-001 ', 1), fila(3, 'cam-001', 1), fila(4, '  ', 1)])).toEqual(['cam-001']);
  });
});

describe('validarFilasCarga: errores', () => {
  it('SKU inexistente', () => {
    const r = validar('entrada', [fila(2, 'NO-EXISTE', 1)]);
    expect(r.filas[0].errores).toEqual([{ codigo: 'SKU_INEXISTENTE', mensaje: 'SKU inexistente' }]);
    expect(r.resumen).toEqual({ validas: 0, conErrores: 1, unidades: 0, movimientos: 0 });
  });

  it('SKU vacío', () => {
    const r = validar('entrada', [fila(2, '  ', 1)]);
    expect(r.filas[0].errores.map((e) => e.codigo)).toEqual(['SKU_VACIO']);
  });

  it.each([0, -3, 1.5, 'abc', '', null])('cantidad inválida %j', (cantidad) => {
    const r = validar('entrada', [fila(2, 'CAM-001', cantidad)]);
    expect(r.filas[0].errores.map((e) => e.codigo)).toEqual(['CANTIDAD_INVALIDA']);
  });

  it('descarga mayor que el stock', () => {
    const r = validar('salida', [fila(2, 'CAM-001', 6)]);
    expect(r.filas[0].errores).toEqual([
      { codigo: 'STOCK_INSUFICIENTE', mensaje: 'Stock insuficiente: hay 5 disponibles', disponible: 5, total: 6 },
    ]);
    expect(r.grupos).toEqual([]);
  });

  it('stock resultante fuera de rango', () => {
    const r = validar('entrada', [fila(2, 'CAM-001', MAX_ENTERO)]);
    expect(r.filas[0].errores.map((e) => e.codigo)).toEqual(['STOCK_FUERA_DE_RANGO']);
  });
});

describe('validarFilasCarga: repetidos y resumen', () => {
  it('suma un SKU repetido con aviso, sin error', () => {
    const r = validar('entrada', [fila(2, 'CAM-001', '3'), fila(5, 'cam-001', 4)]);
    const aviso = {
      codigo: 'SKU_REPETIDO',
      mensaje: 'SKU repetido en las filas 2, 5: se suman 7 unidades en un solo movimiento',
      filas: [2, 5],
      total: 7,
    };
    expect(r.filas.map((f) => f.avisos)).toEqual([[aviso], [aviso]]);
    expect(r.filas.map((f) => f.errores)).toEqual([[], []]);
    expect(r.filas.map((f) => f.stockResultante)).toEqual([12, 12]);
    expect(r.grupos).toEqual([{ productoId: 1, sku: 'CAM-001', total: 7, delta: 7 }]);
    expect(r.resumen).toEqual({ validas: 2, conErrores: 0, unidades: 7, movimientos: 1 });
  });

  it('valida el stock contra el total sumado', () => {
    const r = validar('salida', [fila(2, 'CAM-001', 3), fila(3, 'CAM-001', 3)]);
    expect(r.filas[0].errores[0]).toEqual({
      codigo: 'STOCK_INSUFICIENTE',
      mensaje: 'Stock insuficiente: el total del SKU es 6 y hay 5 disponibles',
      disponible: 5,
      total: 6,
    });
    expect(r.resumen.conErrores).toBe(2);
  });

  it('un grupo con una fila inválida no genera movimiento', () => {
    const r = validar('entrada', [fila(2, 'CAM-001', 2), fila(3, 'cam-001', 'x')]);
    expect(r.grupos).toEqual([]);
    expect(r.resumen).toEqual({ validas: 1, conErrores: 1, unidades: 2, movimientos: 0 });
  });

  it('carga válida mixta con datos del producto', () => {
    const r = validar('entrada', [fila(2, 'cam-001', 2), fila(3, 'ZAP-001', 1)]);
    expect(r.filas[0]).toMatchObject({ sku: 'cam-001', producto: { sku: 'CAM-001', nombre: 'Camisa' }, stockActual: 5, stockResultante: 7 });
    expect(r.grupos).toHaveLength(2);
    expect(r.resumen).toEqual({ validas: 2, conErrores: 0, unidades: 3, movimientos: 2 });
  });
});

describe('validarFilasCarga: stock mínimo', () => {
  const conMinimo = productos([{ ...CAMISA, stockMinimo: 5 }, { ...ZAPATO, stockMinimo: null }]);
  const filaMin = (n, sku, cantidad, stockMinimo) => ({ fila: n, sku, cantidad, stockMinimo });

  it('sin la columna, las filas no traen datos de mínimo', () => {
    const r = validar('entrada', [fila(2, 'CAM-001', 1)], conMinimo);
    expect(r.filas[0]).not.toHaveProperty('stockMinimoNuevo');
    expect(r.grupos[0]).not.toHaveProperty('stockMinimo');
  });

  it('un mínimo válido muestra el actual y el nuevo, y queda en el grupo', () => {
    const r = validar('entrada', [filaMin(2, 'CAM-001', 10, '8')], conMinimo);
    expect(r.filas[0]).toMatchObject({ errores: [], stockMinimo: 8, stockMinimoActual: 5, stockMinimoNuevo: 8 });
    expect(r.grupos[0]).toMatchObject({ sku: 'CAM-001', total: 10, stockMinimo: 8 });
  });

  it('acepta el mínimo 0 y también en una Descarga', () => {
    const r = validar('salida', [filaMin(2, 'CAM-001', 1, 0)], conMinimo);
    expect(r.filas[0].errores).toEqual([]);
    expect(r.grupos[0].stockMinimo).toBe(0);
  });

  it('una celda vacía no cambia el mínimo', () => {
    const r = validar('entrada', [filaMin(2, 'CAM-001', 3, '')], conMinimo);
    expect(r.filas[0]).toMatchObject({ errores: [], stockMinimoActual: 5, stockMinimoNuevo: 5 });
    expect(r.grupos[0]).not.toHaveProperty('stockMinimo');
  });

  it.each(['-1', '2.5', 'abc', -1, 2.5])('mínimo inválido %j', (valor) => {
    const r = validar('entrada', [filaMin(2, 'CAM-001', 3, valor)], conMinimo);
    expect(r.filas[0].errores.map((e) => e.codigo)).toEqual(['STOCK_MINIMO_INVALIDO']);
    expect(r.grupos).toEqual([]);
  });

  it('SKU repetido con el mismo mínimo es válido', () => {
    const r = validar('entrada', [filaMin(2, 'CAM-001', 3, 7), filaMin(3, 'cam-001', 2, '7'), filaMin(4, 'CAM-001', 1, '')], conMinimo);
    expect(r.resumen.conErrores).toBe(0);
    expect(r.grupos).toEqual([expect.objectContaining({ total: 6, stockMinimo: 7 })]);
  });

  it('SKU repetido con mínimos distintos marca esas filas', () => {
    const r = validar('entrada', [filaMin(2, 'CAM-001', 3, 5), filaMin(3, 'CAM-001', 2, 7), filaMin(4, 'CAM-001', 1, '')], conMinimo);
    expect(r.filas[0].errores.map((e) => e.codigo)).toEqual(['STOCK_MINIMO_DISTINTO']);
    expect(r.filas[1].errores.map((e) => e.codigo)).toEqual(['STOCK_MINIMO_DISTINTO']);
    expect(r.filas[2].errores).toEqual([]);
    expect(r.grupos).toEqual([]);
  });

  it('un producto sin mínimo muestra el actual como null', () => {
    const r = validar('entrada', [filaMin(2, 'ZAP-001', 3, 4)], conMinimo);
    expect(r.filas[0]).toMatchObject({ stockMinimoActual: null, stockMinimoNuevo: 4 });
  });
});
