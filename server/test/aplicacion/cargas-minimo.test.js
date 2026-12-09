// La carga masiva fija los stocks mínimos en la misma transacción que los movimientos.
import { describe, expect, it } from 'vitest';
import { crearCasosCargas } from '../../src/application/cargas.js';
import { crearDobles } from './dobles.js';

function preparar() {
  const d = crearDobles({
    productos: [
      { sku: 'CAM-001', stock: 5, stockMinimo: null },
      { sku: 'ZAP-001', stock: 2, stockMinimo: 4 },
    ],
  });
  const porClave = (claves) =>
    new Map(d.filas.filter((f) => claves.includes(f.sku.toLowerCase())).map((f) => [f.sku.toLowerCase(), { ...f }]));
  Object.assign(d.repos.productos, {
    bloquearPorSkus: async (claves) => porClave(claves),
    guardarStocks: async (stocks) => {
      for (const { id, stock } of stocks) d.filas.find((f) => f.id === id).stock = stock;
    },
    guardarMinimos: async (minimos) => {
      for (const { id, stockMinimo } of minimos) d.filas.find((f) => f.id === id).stockMinimo = stockMinimo;
    },
  });
  d.repos.movimientos.insertarVarios = async ({ tipo, fecha, items }) =>
    items.map((it, i) => {
      d.movimientos.push({ id: d.movimientos.length + 1, tipo, fecha, ...it });
      return { id: i + 1, tipo, fecha, ...it };
    });
  return { ...d, casos: crearCasosCargas({ uow: d.uow, reloj: d.reloj }) };
}

describe('aplicar carga con stock mínimo', () => {
  it('fija el mínimo y actualiza el stock; la celda vacía conserva el mínimo', async () => {
    const { casos, filas } = preparar();
    await casos.aplicar({
      tipo: 'entrada',
      filas: [
        { fila: 2, sku: 'CAM-001', cantidad: 10, stockMinimo: '8' },
        { fila: 3, sku: 'ZAP-001', cantidad: 3, stockMinimo: '' },
      ],
    });
    expect(filas.map((f) => [f.sku, f.stock, f.stockMinimo])).toEqual([
      ['CAM-001', 15, 8],
      ['ZAP-001', 5, 4],
    ]);
  });

  it('con una fila con error no guarda mínimos ni movimientos', async () => {
    const { casos, filas, movimientos } = preparar();
    await expect(
      casos.aplicar({
        tipo: 'entrada',
        filas: [
          { fila: 2, sku: 'CAM-001', cantidad: 10, stockMinimo: 8 },
          { fila: 3, sku: 'NO-EXISTE', cantidad: 1, stockMinimo: '' },
        ],
      }),
    ).rejects.toMatchObject({ codigo: 'CARGA_CON_ERRORES' });
    expect(filas[0]).toMatchObject({ stock: 5, stockMinimo: null });
    expect(movimientos).toEqual([]);
  });

  it('si falla después de guardar los mínimos, la transacción los revierte', async () => {
    const { casos, filas, repos } = preparar();
    repos.movimientos.insertarVarios = async () => {
      throw new Error('fallo de la base');
    };
    await expect(
      casos.aplicar({ tipo: 'entrada', filas: [{ fila: 2, sku: 'CAM-001', cantidad: 1, stockMinimo: 8 }] }),
    ).rejects.toThrow('fallo de la base');
    expect(filas[0]).toMatchObject({ stock: 5, stockMinimo: null });
  });
});
