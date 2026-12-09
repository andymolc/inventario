import { describe, expect, it } from 'vitest';
import { query } from '../src/infrastructure/db/pool.js';
import { api, apiComo, CATEGORIA, crearProducto } from './helpers.js';

describe('Alta de producto', () => {
  it('alta válida: guarda el producto con stock 0', async () => {
    const res = await api()
      .post('/api/productos')
      .send({ sku: '  CAM-001 ', nombre: ' Camisa Oxford blanca ', categoriaId: CATEGORIA.camisas });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      sku: 'CAM-001',
      nombre: 'Camisa Oxford blanca',
      categoriaId: CATEGORIA.camisas,
      categoria: 'camisas',
      stock: 0,
    });
  });

  it('acepta stock 0 explícito', async () => {
    const res = await api()
      .post('/api/productos')
      .send({ sku: 'CAM-002', nombre: 'Camisa', categoriaId: CATEGORIA.camisas, stock: 0 });
    expect(res.status).toBe(201);
    expect(res.body.stock).toBe(0);
  });

  it('falta un campo obligatorio: 400 indicando el campo y no guarda nada', async () => {
    const res = await api().post('/api/productos').send({ sku: 'CAM-001', categoriaId: CATEGORIA.camisas });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('VALIDACION');
    expect(res.body.error.detalles).toEqual([{ campo: 'nombre', mensaje: 'El nombre es obligatorio' }]);
    const { rows } = await query('SELECT count(*)::int AS n FROM productos');
    expect(rows[0].n).toBe(0);
  });

  it('rechaza SKU o nombre compuestos solo de espacios', async () => {
    const res = await api().post('/api/productos').send({ sku: '   ', nombre: '  ', categoriaId: CATEGORIA.camisas });
    expect(res.status).toBe(400);
    expect(res.body.error.detalles.map((d) => d.campo).sort()).toEqual(['nombre', 'sku']);
  });

  it('categoría inexistente: 400', async () => {
    const res = await api().post('/api/productos').send({ sku: 'X-1', nombre: 'X', categoriaId: 999 });
    expect(res.status).toBe(400);
    expect(res.body.error.mensaje).toBe('La categoría no existe');
  });

  it('se intenta fijar stock en el alta: 400 indicando que el stock solo cambia con movimientos', async () => {
    const res = await api()
      .post('/api/productos')
      .send({ sku: 'CAM-001', nombre: 'Camisa', categoriaId: CATEGORIA.camisas, stock: 10 });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('STOCK_NO_EDITABLE');
    expect(res.body.error.mensaje).toMatch(/solo cambia con movimientos/);
  });
});

describe('SKU único', () => {
  it('SKU repetido con otras mayúsculas: 409', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await api()
      .post('/api/productos')
      .send({ sku: 'cam-001', nombre: 'Otra', categoriaId: CATEGORIA.camisas });
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('SKU_DUPLICADO');
    expect(res.body.error.mensaje).toMatch(/ya existe/i);
  });
});

describe('Consulta de productos', () => {
  it('listado completo con SKU, nombre, categoría y stock', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await crearProducto({ sku: 'ZAP-001', nombre: 'Zapato', categoriaId: CATEGORIA.zapatos });
    const res = await api().get('/api/productos');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    for (const p of res.body) {
      expect(Object.keys(p)).toEqual(expect.arrayContaining(['sku', 'nombre', 'categoria', 'stock']));
    }
  });

  it('filtro por categoría', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await crearProducto({ sku: 'ZAP-001', nombre: 'Zapato', categoriaId: CATEGORIA.zapatos });
    const res = await api().get(`/api/productos?categoriaId=${CATEGORIA.zapatos}`);
    expect(res.status).toBe(200);
    expect(res.body.map((p) => p.sku)).toEqual(['ZAP-001']);
  });

  it('filtro con categoría inválida: 400', async () => {
    const res = await api().get('/api/productos?categoriaId=abc');
    expect(res.status).toBe(400);
  });

  it('obtiene un producto por SKU sin distinguir mayúsculas', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await api().get('/api/productos/cam-001');
    expect(res.status).toBe(200);
    expect(res.body.sku).toBe('CAM-001');
  });

  it('SKU no encontrado: 404', async () => {
    const res = await api().get('/api/productos/NO-EXISTE');
    expect(res.status).toBe(404);
    expect(res.body.error.codigo).toBe('NO_ENCONTRADO');
  });
});

describe('Edición de producto', () => {
  it('edición válida: cambia el nombre y el stock queda igual', async () => {
    await crearProducto({ sku: 'CAM-001' });
    await query("UPDATE productos SET stock = 7 WHERE sku = 'CAM-001'");
    const res = await api().patch('/api/productos/CAM-001').send({ nombre: 'Camisa Oxford celeste' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ nombre: 'Camisa Oxford celeste', stock: 7 });
  });

  it('cambia la categoría', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await api().patch('/api/productos/CAM-001').send({ categoriaId: CATEGORIA.telas });
    expect(res.status).toBe(200);
    expect(res.body.categoria).toBe('telas');
  });

  it('acepta el mismo SKU sin cambios', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await api().patch('/api/productos/CAM-001').send({ sku: 'CAM-001', nombre: 'Nuevo' });
    expect(res.status).toBe(200);
  });

  it('se intenta editar el stock: 400', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await api().patch('/api/productos/CAM-001').send({ stock: 50 });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('STOCK_NO_EDITABLE');
    const actual = await api().get('/api/productos/CAM-001');
    expect(actual.body.stock).toBe(0);
  });

  it('se intenta cambiar el SKU: 400', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await api().patch('/api/productos/CAM-001').send({ sku: 'CAM-999' });
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('SKU_NO_EDITABLE');
    expect(res.body.error.mensaje).toBe('El SKU no se puede modificar');
  });

  it('categoría inexistente: 400', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await api().patch('/api/productos/CAM-001').send({ categoriaId: 999 });
    expect(res.status).toBe(400);
  });

  it('producto inexistente: 404', async () => {
    const res = await api().patch('/api/productos/NO-EXISTE').send({ nombre: 'X' });
    expect(res.status).toBe(404);
  });
});

describe('Baja de producto', () => {
  it('baja sin movimientos: lo elimina y deja de aparecer', async () => {
    await crearProducto({ sku: 'CAM-001' });
    const res = await api().delete('/api/productos/CAM-001');
    expect(res.status).toBe(204);
    const lista = await api().get('/api/productos');
    expect(lista.body).toEqual([]);
  });

  it('baja con movimientos: 409', async () => {
    const p = await crearProducto({ sku: 'CAM-001' });
    await query("INSERT INTO movimientos (producto_id, tipo, cantidad, fecha) VALUES ($1, 'entrada', 1, '2026-12-01')", [
      p.id,
    ]);
    const res = await api().delete('/api/productos/CAM-001');
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('PRODUCTO_CON_MOVIMIENTOS');
    expect(res.body.error.mensaje).toMatch(/tiene movimientos registrados/);
  });

  it('producto inexistente: 404', async () => {
    const res = await api().delete('/api/productos/NO-EXISTE');
    expect(res.status).toBe(404);
  });
});

describe('Stock mínimo del producto', () => {
  it('alta con mínimo 8: stock 0 y por reabastecer', async () => {
    const res = await api()
      .post('/api/productos')
      .send({ sku: 'CAM-002', nombre: 'Camisa', categoriaId: CATEGORIA.camisas, stockMinimo: 8 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ stock: 0, stockMinimo: 8, porReabastecer: true });
  });

  it('alta sin mínimo: null y no está por reabastecer', async () => {
    const p = await crearProducto({ sku: 'CAM-003' });
    expect(p).toMatchObject({ stockMinimo: null, porReabastecer: false });
  });

  it.each([-1, 2.5, 'diez'])('mínimo inválido %j: 400 y no guarda nada', async (stockMinimo) => {
    const res = await api()
      .post('/api/productos')
      .send({ sku: 'CAM-004', nombre: 'Camisa', categoriaId: CATEGORIA.camisas, stockMinimo });
    expect(res.status).toBe(400);
    expect(res.body.error.detalles).toEqual([expect.objectContaining({ campo: 'stockMinimo' })]);
    expect((await api().get('/api/productos/CAM-004')).status).toBe(404);
  });

  it('edición: cambia a 12, luego lo quita con null; el stock queda igual', async () => {
    await crearProducto({ sku: 'CAM-001', stockMinimo: 5 });
    await query("UPDATE productos SET stock = 7 WHERE sku = 'CAM-001'");
    const cambio = await api().patch('/api/productos/CAM-001').send({ stockMinimo: 12 });
    expect(cambio.status).toBe(200);
    expect(cambio.body).toMatchObject({ stock: 7, stockMinimo: 12, porReabastecer: true });

    const nombre = await api().patch('/api/productos/CAM-001').send({ nombre: 'Otra' });
    expect(nombre.body.stockMinimo).toBe(12);

    const quitar = await api().patch('/api/productos/CAM-001').send({ stockMinimo: null });
    expect(quitar.body).toMatchObject({ stock: 7, stockMinimo: null, porReabastecer: false });
  });

  it('edición con mínimo -1: 400 y el mínimo queda igual', async () => {
    await crearProducto({ sku: 'CAM-001', stockMinimo: 5 });
    const res = await api().patch('/api/productos/CAM-001').send({ stockMinimo: -1 });
    expect(res.status).toBe(400);
    expect((await api().get('/api/productos/CAM-001')).body.stockMinimo).toBe(5);
  });

  it('un operador que cambia el mínimo recibe 403 y el mínimo queda igual', async () => {
    await crearProducto({ sku: 'CAM-001', stockMinimo: 5 });
    const res = await apiComo('operador').patch('/api/productos/CAM-001').send({ stockMinimo: 1 });
    expect(res.status).toBe(403);
    expect(res.body.error.codigo).toBe('SIN_PERMISO');
    expect((await api().get('/api/productos/CAM-001')).body.stockMinimo).toBe(5);
  });

  it('la lista devuelve stockMinimo y porReabastecer de cada producto', async () => {
    await crearProducto({ sku: 'ZAP-001', categoriaId: CATEGORIA.zapatos, stockMinimo: 10 });
    await crearProducto({ sku: 'ZAP-002', categoriaId: CATEGORIA.zapatos, stockMinimo: 5 });
    await query("UPDATE productos SET stock = 3 WHERE sku = 'ZAP-001'");
    await query("UPDATE productos SET stock = 6 WHERE sku = 'ZAP-002'");
    const res = await api().get('/api/productos');
    expect(res.body.map((p) => [p.sku, p.stockMinimo, p.porReabastecer])).toEqual([
      ['ZAP-001', 10, true],
      ['ZAP-002', 5, false],
    ]);
  });
});
