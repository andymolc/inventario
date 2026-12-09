import { describe, expect, it } from 'vitest';
import { hoyNegocio } from '../src/infrastructure/reloj.js';
import { query } from '../src/infrastructure/db/pool.js';
import { api, crearProducto, registrarMovimiento } from './helpers.js';

async function stockDe(sku) {
  const res = await api().get(`/api/productos/${sku}`);
  return res.body.stock;
}

function mañanaNegocio() {
  const [a, m, d] = hoyNegocio().split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

describe('Registro de movimiento', () => {
  it('entrada válida: guarda el movimiento y suma al stock', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 10, fecha: '2026-12-08' });
    expect(res.status).toBe(201);
    expect(res.body.stock).toBe(10);
    expect(res.body.movimiento).toMatchObject({
      sku: 'CAM-001',
      tipo: 'entrada',
      cantidad: 10,
      fecha: '2026-12-08',
    });
    expect(res.body.movimiento.id).toEqual(expect.any(Number));
    expect(await stockDe('CAM-001')).toBe(10);
  });

  it('salida válida: resta del stock', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 10 });
    const res = await registrarMovimiento({ sku: 'cam-001', tipo: 'salida', cantidad: 4 });
    expect(res.status).toBe(201);
    expect(res.body.stock).toBe(6);
    expect(await stockDe('CAM-001')).toBe(6);
  });

  it('fecha por defecto: usa la fecha actual del negocio', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 1 });
    expect(res.status).toBe(201);
    expect(res.body.movimiento.fecha).toBe(hoyNegocio());
  });

  it.each([
    ['cero', 0],
    ['negativa', -3],
    ['con decimales', 1.5],
    ['como texto', '5'],
  ])('cantidad inválida (%s): 400 y el stock no cambia', async (_nombre, cantidad) => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('VALIDACION');
    expect(await stockDe('CAM-001')).toBe(0);
  });

  it('tipo inválido: 400', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await registrarMovimiento({ sku: 'CAM-001', tipo: 'ajuste', cantidad: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error.mensaje).toMatch(/entrada o salida/);
  });

  it('SKU inexistente: 404', async () => {
    const res = await registrarMovimiento({ sku: 'NO-EXISTE', tipo: 'entrada', cantidad: 1 });
    expect(res.status).toBe(404);
    expect(res.body.error.mensaje).toMatch(/No existe un producto/);
  });

  it('fecha futura: 400', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 1, fecha: mañanaNegocio() });
    expect(res.status).toBe(400);
    expect(res.body.error.mensaje).toMatch(/posterior a hoy/);
    expect(await stockDe('CAM-001')).toBe(0);
  });

  it.each(['2026-02-30', '08/12/2026', 'ayer'])('fecha inválida (%s): 400', async (fecha) => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 1, fecha });
    expect(res.status).toBe(400);
  });
});

describe('Stock nunca negativo', () => {
  it('salida mayor que el stock: 409 con el stock disponible, no guarda nada', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 6 });
    const res = await registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 7 });
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('STOCK_INSUFICIENTE');
    expect(res.body.error.detalles).toEqual({ disponible: 6 });
    expect(res.body.error.mensaje).toMatch(/Stock insuficiente/);
    expect(await stockDe('CAM-001')).toBe(6);
    const { rows } = await query('SELECT count(*)::int AS n FROM movimientos');
    expect(rows[0].n).toBe(1);
  });

  it('salida igual al stock: se acepta y queda en 0', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 6 });
    const res = await registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 6 });
    expect(res.status).toBe(201);
    expect(res.body.stock).toBe(0);
  });

  it('salidas simultáneas: con stock 5, de dos salidas de 3 solo se acepta una', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 5 });
    const respuestas = await Promise.all([
      registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 3 }),
      registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 3 }),
    ]);
    expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stockDe('CAM-001')).toBe(2);
  });

  it('muchas salidas simultáneas nunca dejan el stock negativo', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 5 });
    const respuestas = await Promise.all(
      Array.from({ length: 12 }, () => registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 1 })),
    );
    expect(respuestas.filter((r) => r.status === 201)).toHaveLength(5);
    expect(respuestas.filter((r) => r.status === 409)).toHaveLength(7);
    expect(await stockDe('CAM-001')).toBe(0);
  });
});

describe('Historial de movimientos por producto', () => {
  it('ver historial: del más reciente al más antiguo, con tipo, cantidad y fecha', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 10, fecha: '2026-12-01' });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 2, fecha: '2026-12-03' });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 1, fecha: '2026-12-03' });
    const res = await api().get('/api/productos/CAM-001/movimientos');
    expect(res.status).toBe(200);
    expect(res.body.map(({ tipo, cantidad, fecha }) => ({ tipo, cantidad, fecha }))).toEqual([
      { tipo: 'salida', cantidad: 1, fecha: '2026-12-03' },
      { tipo: 'salida', cantidad: 2, fecha: '2026-12-03' },
      { tipo: 'entrada', cantidad: 10, fecha: '2026-12-01' },
    ]);
  });

  it('producto inexistente: 404', async () => {
    const res = await api().get('/api/productos/NO-EXISTE/movimientos');
    expect(res.status).toBe(404);
  });
});

describe('Stock solo cambia por movimientos y movimientos inmutables', () => {
  it('el stock es igual a entradas menos salidas', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 10 });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 5 });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 4 });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 20 }); // rechazada
    const { rows } = await query(`
      SELECT p.stock,
             COALESCE(SUM(CASE WHEN m.tipo = 'entrada' THEN m.cantidad ELSE -m.cantidad END), 0)::int AS calculado
      FROM productos p LEFT JOIN movimientos m ON m.producto_id = p.id
      WHERE p.sku = 'CAM-001' GROUP BY p.stock`);
    expect(rows[0]).toEqual({ stock: 11, calculado: 11 });
    expect(await stockDe('CAM-001')).toBe(11);
  });

  it('corrección de un error con un movimiento contrario: ambos quedan en el historial', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 10 });
    await registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 9 });
    expect(await stockDe('CAM-001')).toBe(1);
    const historial = await api().get('/api/productos/CAM-001/movimientos');
    expect(historial.body).toHaveLength(2);
  });

  it.each(['put', 'patch', 'delete'])('no existe %s sobre movimientos (404)', async (metodo) => {
    await crearProducto({ sku: 'CAM-001' });
    const creado = await registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 3 });
    const res = await api()[metodo](`/api/movimientos/${creado.body.movimiento.id}`).send({ cantidad: 1 });
    expect(res.status).toBe(404);
    expect(await stockDe('CAM-001')).toBe(3);
  });
});
