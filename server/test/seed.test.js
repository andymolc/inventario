import { describe, expect, it } from 'vitest';
import { query } from '../src/infrastructure/db/pool.js';
import { sembrar } from '../src/infrastructure/seed/sembrar.js';
import { api, crearProducto } from './helpers.js';

describe('seed de datos de ejemplo', () => {
  it('carga ~30 productos en las 5 categorías con stock coherente y datos para el dashboard', async () => {
    const r = await sembrar();
    expect(r.productos).toBeGreaterThanOrEqual(25);
    expect(r.productos).toBeLessThanOrEqual(35);

    const { rows: porCategoria } = await query(
      'SELECT c.nombre, count(p.id)::int AS n FROM categorias c LEFT JOIN productos p ON p.categoria_id = c.id GROUP BY c.nombre',
    );
    expect(porCategoria).toHaveLength(5);
    expect(porCategoria.every((c) => c.n > 0)).toBe(true);

    const { rows: incoherentes } = await query(`
      SELECT p.sku FROM productos p LEFT JOIN movimientos m ON m.producto_id = p.id GROUP BY p.id
      HAVING p.stock <> COALESCE(SUM(CASE WHEN m.tipo = 'entrada' THEN m.cantidad ELSE -m.cantidad END), 0)`);
    expect(incoherentes).toEqual([]);

    const { rows: rango } = await query(
      "SELECT (current_date - min(fecha)) AS dias, count(*)::int AS n FROM movimientos",
    );
    expect(rango[0].n).toBe(r.movimientos);
    expect(rango[0].dias).toBeLessThanOrEqual(91);

    const categorias = await api().get('/api/dashboard/categorias');
    expect(categorias.body.total).toBe(r.unidades);
    expect(categorias.body.categorias.every((c) => c.unidades > 0)).toBe(true);

    const rotacion = await api().get('/api/dashboard/rotacion');
    expect(rotacion.body.productos).toHaveLength(10);

    const estancados = await api().get('/api/dashboard/estancados');
    expect(estancados.body.productos.length).toBeGreaterThanOrEqual(3);
    expect(estancados.body.productos.some((p) => p.ultimaSalida === null)).toBe(true);

    const { rows: agotados } = await query('SELECT count(*)::int AS n FROM productos WHERE stock = 0');
    expect(agotados[0].n).toBeGreaterThan(0);
  });

  it('asigna stocks mínimos: algunos productos quedan por reabastecer y otros no', async () => {
    await sembrar();
    const { rows } = await query(
      `SELECT count(*) FILTER (WHERE stock_minimo IS NOT NULL)::int AS con_minimo,
              count(*) FILTER (WHERE stock_minimo IS NOT NULL AND stock <= stock_minimo)::int AS por_reabastecer,
              count(*) FILTER (WHERE stock_minimo IS NOT NULL AND stock > stock_minimo)::int AS holgados
       FROM productos`,
    );
    expect(rows[0].con_minimo).toBeGreaterThanOrEqual(6);
    expect(rows[0].por_reabastecer).toBeGreaterThan(0);
    expect(rows[0].holgados).toBeGreaterThan(0);
    const reabastecer = await api().get('/api/dashboard/reabastecer');
    expect(reabastecer.body.total).toBe(rows[0].por_reabastecer);
  });

  it('es reproducible', async () => {
    const a = await sembrar();
    const { rows: primero } = await query('SELECT sku, stock, stock_minimo FROM productos ORDER BY sku');
    const b = await sembrar({ reset: true });
    const { rows: segundo } = await query('SELECT sku, stock, stock_minimo FROM productos ORDER BY sku');
    expect(b).toEqual(a);
    expect(segundo).toEqual(primero);
  });

  it('se detiene si ya hay productos y no se pidió reset', async () => {
    await crearProducto({ sku: 'X-1' });
    await expect(sembrar()).rejects.toMatchObject({ codigo: 'BASE_CON_DATOS' });
    const { rows } = await query('SELECT count(*)::int AS n FROM productos');
    expect(rows[0].n).toBe(1);
  });
});
