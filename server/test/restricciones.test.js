import { describe, expect, it } from 'vitest';
import { query } from '../src/infrastructure/db/pool.js';

describe('restricciones de la base', () => {
  it('rechaza un SKU repetido con otras mayúsculas', async () => {
    await query("INSERT INTO productos (sku, nombre, categoria_id) VALUES ('CAM-001', 'Camisa', 2)");
    await expect(
      query("INSERT INTO productos (sku, nombre, categoria_id) VALUES ('cam-001', 'Otra', 2)"),
    ).rejects.toMatchObject({ code: '23505', constraint: 'productos_sku_unico' });
  });

  it('rechaza un UPDATE que deja el stock en negativo', async () => {
    await query("INSERT INTO productos (sku, nombre, categoria_id, stock) VALUES ('CAM-002', 'Camisa', 2, 3)");
    await expect(query("UPDATE productos SET stock = stock - 4 WHERE sku = 'CAM-002'")).rejects.toMatchObject({
      code: '23514',
      constraint: 'productos_stock_no_negativo',
    });
  });

  it('rechaza un stock mínimo negativo y admite NULL', async () => {
    await query("INSERT INTO productos (sku, nombre, categoria_id) VALUES ('CAM-004', 'Camisa', 2)");
    const { rows } = await query("SELECT stock_minimo FROM productos WHERE sku = 'CAM-004'");
    expect(rows[0].stock_minimo).toBeNull();
    await expect(query("UPDATE productos SET stock_minimo = -1 WHERE sku = 'CAM-004'")).rejects.toMatchObject({
      code: '23514',
      constraint: 'productos_stock_minimo_no_negativo',
    });
  });

  it('impide borrar un producto con movimientos', async () => {
    await query("INSERT INTO productos (sku, nombre, categoria_id) VALUES ('CAM-003', 'Camisa', 2)");
    await query("INSERT INTO movimientos (producto_id, tipo, cantidad, fecha) VALUES (1, 'entrada', 1, '2026-12-01')");
    await expect(query('DELETE FROM productos WHERE id = 1')).rejects.toMatchObject({ code: '23503' });
  });
});
