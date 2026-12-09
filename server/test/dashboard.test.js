import { describe, expect, it } from 'vitest';
import { hoyNegocio } from '../src/infrastructure/reloj.js';
import { query } from '../src/infrastructure/db/pool.js';
import { api, apiComo, apiSinSesion, CATEGORIA, crearProducto, registrarMovimiento } from './helpers.js';

// Fecha de hace n días respecto de hoy en la zona del negocio.
function haceDias(n) {
  const [a, m, d] = hoyNegocio().split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d - n)).toISOString().slice(0, 10);
}

// Inserta movimientos con fecha pasada y deja el stock coherente con ellos.
async function producto(sku, categoriaId, movimientos = []) {
  const p = await crearProducto({ sku, nombre: `Producto ${sku}`, categoriaId });
  let stock = 0;
  for (const [tipo, cantidad, dias] of movimientos) {
    await query('INSERT INTO movimientos (producto_id, tipo, cantidad, fecha) VALUES ($1, $2, $3, $4)', [
      p.id,
      tipo,
      cantidad,
      haceDias(dias),
    ]);
    stock += tipo === 'entrada' ? cantidad : -cantidad;
  }
  await query('UPDATE productos SET stock = $2 WHERE id = $1', [p.id, stock]);
  return p;
}

describe('GET /api/dashboard/categorias', () => {
  it('totales por categoría y total general', async () => {
    await producto('CAM-001', CATEGORIA.camisas, [['entrada', 10, 1]]);
    await producto('CAM-002', CATEGORIA.camisas, [['entrada', 5, 1]]);
    await producto('ZAP-001', CATEGORIA.zapatos, [['entrada', 3, 1]]);
    const res = await api().get('/api/dashboard/categorias');
    expect(res.status).toBe(200);
    expect(res.body.categorias.map((c) => [c.nombre, c.unidades])).toEqual([
      ['telas', 0],
      ['camisas', 15],
      ['pantalones', 0],
      ['zapatos', 3],
      ['sombreros', 0],
    ]);
    expect(res.body.total).toBe(18);
  });

  it('inventario vacío: todo en 0', async () => {
    const res = await api().get('/api/dashboard/categorias');
    expect(res.body.categorias.every((c) => c.unidades === 0)).toBe(true);
    expect(res.body.categorias).toHaveLength(5);
    expect(res.body.total).toBe(0);
  });
});

describe('GET /api/dashboard/rotacion', () => {
  it('ranking de alta rotación en los últimos 30 días, sin productos sin salidas', async () => {
    await producto('CAM-001', CATEGORIA.camisas, [['entrada', 100, 40], ['salida', 30, 10], ['salida', 10, 0]]);
    await producto('ZAP-001', CATEGORIA.zapatos, [['entrada', 50, 40], ['salida', 25, 29]]);
    await producto('SOM-001', CATEGORIA.sombreros, [['entrada', 5, 10]]);
    const res = await api().get('/api/dashboard/rotacion');
    expect(res.status).toBe(200);
    expect(res.body.dias).toBe(30);
    expect(res.body.productos.map((p) => [p.sku, p.unidades])).toEqual([
      ['CAM-001', 40],
      ['ZAP-001', 25],
    ]);
    expect(res.body.productos[0]).toMatchObject({ nombre: 'Producto CAM-001', categoria: 'camisas', stock: 60 });
  });

  it('salidas fuera del período no cuentan (el límite es hoy menos N-1 días)', async () => {
    await producto('PAN-001', CATEGORIA.pantalones, [['entrada', 10, 60], ['salida', 2, 45]]);
    await producto('PAN-002', CATEGORIA.pantalones, [['entrada', 10, 60], ['salida', 2, 30]]);
    const res = await api().get('/api/dashboard/rotacion?dias=30');
    expect(res.body.productos).toEqual([]);
  });

  it('más de 10 productos con salidas: muestra los 10 con más unidades, empates por SKU', async () => {
    for (let i = 1; i <= 14; i += 1) {
      await producto(`CAM-${String(i).padStart(3, '0')}`, CATEGORIA.camisas, [['entrada', 100, 20], ['salida', i <= 4 ? 1 : i, 5]]);
    }
    const res = await api().get('/api/dashboard/rotacion');
    expect(res.body.productos).toHaveLength(10);
    expect(res.body.productos[0].sku).toBe('CAM-014');
    expect(res.body.productos.at(-1).sku).toBe('CAM-005');
  });

  it('empates ordenados por SKU', async () => {
    await producto('B-1', CATEGORIA.telas, [['entrada', 9, 3], ['salida', 4, 1]]);
    await producto('A-1', CATEGORIA.telas, [['entrada', 9, 3], ['salida', 4, 1]]);
    const res = await api().get('/api/dashboard/rotacion');
    expect(res.body.productos.map((p) => p.sku)).toEqual(['A-1', 'B-1']);
  });

  it('período configurable', async () => {
    await producto('CAM-001', CATEGORIA.camisas, [['entrada', 10, 20], ['salida', 3, 10], ['salida', 2, 2]]);
    const res = await api().get('/api/dashboard/rotacion?dias=7');
    expect(res.body.productos[0].unidades).toBe(2);
  });

  it.each(['0', '366', 'abc', '1.5'])('días fuera de rango (%s): 400', async (d) => {
    const res = await api().get(`/api/dashboard/rotacion?dias=${d}`);
    expect(res.status).toBe(400);
    expect(res.body.error.mensaje).toMatch(/entre 1 y 365/);
  });
});

describe('GET /api/dashboard/estancados', () => {
  it('producto sin salidas recientes: aparece con los días desde la última salida', async () => {
    await producto('SOM-002', CATEGORIA.sombreros, [['entrada', 10, 80], ['salida', 2, 75]]);
    const res = await api().get('/api/dashboard/estancados');
    expect(res.status).toBe(200);
    expect(res.body.dias).toBe(60);
    expect(res.body.productos).toEqual([
      expect.objectContaining({ sku: 'SOM-002', stock: 8, dias: 75, ultimaSalida: haceDias(75), categoria: 'sombreros' }),
    ]);
  });

  it('producto que nunca tuvo salidas: días desde su primer movimiento', async () => {
    await producto('TEL-003', CATEGORIA.telas, [['entrada', 15, 70], ['entrada', 5, 10]]);
    const res = await api().get('/api/dashboard/estancados');
    expect(res.body.productos).toEqual([expect.objectContaining({ sku: 'TEL-003', ultimaSalida: null, dias: 70 })]);
  });

  it('producto recién ingresado: no aparece', async () => {
    await producto('TEL-004', CATEGORIA.telas, [['entrada', 10, 5]]);
    const res = await api().get('/api/dashboard/estancados');
    expect(res.body.productos).toEqual([]);
  });

  it('producto sin stock: no aparece', async () => {
    await producto('PAN-002', CATEGORIA.pantalones, [['entrada', 4, 95], ['salida', 4, 90]]);
    const res = await api().get('/api/dashboard/estancados');
    expect(res.body.productos).toEqual([]);
  });

  it('una salida reciente lo saca de la lista; el límite es exactamente M días', async () => {
    await producto('CAM-001', CATEGORIA.camisas, [['entrada', 10, 100], ['salida', 1, 59]]);
    await producto('CAM-002', CATEGORIA.camisas, [['entrada', 10, 100], ['salida', 1, 60]]);
    const res = await api().get('/api/dashboard/estancados?dias=60');
    expect(res.body.productos.map((p) => p.sku)).toEqual(['CAM-002']);
  });

  it('ordena de más a menos días y respeta el período configurado', async () => {
    await producto('A', CATEGORIA.telas, [['entrada', 1, 20]]);
    await producto('B', CATEGORIA.telas, [['entrada', 1, 40]]);
    await producto('C', CATEGORIA.telas, [['entrada', 1, 5]]);
    const res = await api().get('/api/dashboard/estancados?dias=10');
    expect(res.body.productos.map((p) => [p.sku, p.dias])).toEqual([
      ['B', 40],
      ['A', 20],
    ]);
  });

  it('días fuera de rango: 400', async () => {
    expect((await api().get('/api/dashboard/estancados?dias=400')).status).toBe(400);
  });
});

describe('GET /api/dashboard/reabastecer', () => {
  async function conStock(sku, stock, stockMinimo) {
    await crearProducto({ sku, nombre: `Producto ${sku}`, categoriaId: CATEGORIA.zapatos, stockMinimo });
    if (stock > 0) await registrarMovimiento({ sku, tipo: 'entrada', cantidad: stock });
  }

  it('el operador recibe la lista en orden de urgencia y el total', async () => {
    await conStock('C-1', 9, 10);
    await conStock('A-1', 0, 5);
    await conStock('B-1', 2, 10);
    await conStock('OK-1', 6, 5);
    await conStock('SIN-1', 0, null);
    const res = await apiComo('operador').get('/api/dashboard/reabastecer');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.productos).toEqual([
      { sku: 'A-1', nombre: 'Producto A-1', categoria: 'zapatos', stock: 0, stockMinimo: 5, faltantes: 5 },
      { sku: 'B-1', nombre: 'Producto B-1', categoria: 'zapatos', stock: 2, stockMinimo: 10, faltantes: 8 },
      { sku: 'C-1', nombre: 'Producto C-1', categoria: 'zapatos', stock: 9, stockMinimo: 10, faltantes: 1 },
    ]);
  });

  it('nada por reabastecer: total 0', async () => {
    await conStock('OK-1', 6, 5);
    expect((await api().get('/api/dashboard/reabastecer')).body).toEqual({ total: 0, productos: [] });
  });

  it('una entrada que supera el mínimo saca al producto de la lista', async () => {
    await conStock('B-1', 2, 10);
    expect((await api().get('/api/dashboard/reabastecer')).body.total).toBe(1);
    await registrarMovimiento({ sku: 'B-1', tipo: 'entrada', cantidad: 9 });
    expect((await api().get('/api/dashboard/reabastecer')).body.total).toBe(0);
  });

  it('sin sesión: 401 NO_AUTENTICADO', async () => {
    const res = await apiSinSesion().get('/api/dashboard/reabastecer');
    expect(res.status).toBe(401);
    expect(res.body.error.codigo).toBe('NO_AUTENTICADO');
  });
});
