// Repositorios PostgreSQL y unidad de trabajo contra inventario_test.
import { describe, expect, it } from 'vitest';
import { Producto } from '../src/domain/producto.js';
import { pool, query } from '../src/infrastructure/db/pool.js';
import { crearUnidadDeTrabajo } from '../src/infrastructure/db/unidadDeTrabajo.js';
import { crearRepositorios } from '../src/infrastructure/repositorios/index.js';

const uow = crearUnidadDeTrabajo(pool);
const repos = crearRepositorios(pool);
const stockDe = async (sku) => (await query('SELECT stock FROM productos WHERE sku = $1', [sku])).rows[0].stock;

async function crearCamisa(stock = 5) {
  await repos.productos.crear({ sku: 'CAM-001', nombre: 'Camisa', categoriaId: 2 });
  if (stock > 0) await query('UPDATE productos SET stock = $1', [stock]);
}

describe('unidad de trabajo', () => {
  it('confirma los cambios si la función termina bien', async () => {
    await crearCamisa();
    await uow.ejecutar(async ({ productos, movimientos }) => {
      const p = await productos.bloquearPorSku('cam-001');
      p.aplicarMovimiento('salida', 2);
      await productos.guardarStock(p);
      await movimientos.insertar({ productoId: p.id, tipo: 'salida', cantidad: 2, fecha: '2026-12-01' });
    });
    expect(await stockDe('CAM-001')).toBe(3);
    expect((await query('SELECT count(*)::int AS n FROM movimientos')).rows[0].n).toBe(1);
  });

  it('revierte todo si la función lanza', async () => {
    await crearCamisa();
    await expect(
      uow.ejecutar(async ({ productos, movimientos }) => {
        const p = await productos.bloquearPorSku('CAM-001');
        p.aplicarMovimiento('salida', 2);
        await productos.guardarStock(p);
        await movimientos.insertar({ productoId: p.id, tipo: 'salida', cantidad: 2, fecha: '2026-12-01' });
        throw new Error('falla');
      }),
    ).rejects.toThrow('falla');
    expect(await stockDe('CAM-001')).toBe(5);
    expect((await query('SELECT count(*)::int AS n FROM movimientos')).rows[0].n).toBe(0);
  });
});

describe('repositorio de productos', () => {
  it('bloquearPorSku devuelve un Producto o null', async () => {
    await crearCamisa(4);
    await uow.ejecutar(async ({ productos }) => {
      const p = await productos.bloquearPorSku(' cam-001 '.trim());
      expect(p).toBeInstanceOf(Producto);
      expect(p).toMatchObject({ sku: 'CAM-001', stock: 4, categoriaId: 2 });
      expect(await productos.bloquearPorSku('NO-EXISTE')).toBeNull();
    });
  });

  it('buscarPorSku devuelve el producto con su categoría', async () => {
    await crearCamisa(0);
    expect(JSON.parse(JSON.stringify(await repos.productos.buscarPorSku('cam-001')))).toEqual({
      id: expect.any(Number),
      sku: 'CAM-001',
      nombre: 'Camisa',
      categoriaId: 2,
      categoria: 'camisas',
      stock: 0,
      stockMinimo: null,
      porReabastecer: false,
    });
  });

  it('crear con y sin stock mínimo; actualizar lo cambia, lo quita y no lo toca si no viene', async () => {
    await repos.productos.crear({ sku: 'MIN-001', nombre: 'Con mínimo', categoriaId: 2, stockMinimo: 8 });
    await repos.productos.crear({ sku: 'MIN-002', nombre: 'Sin mínimo', categoriaId: 2 });
    const con = await repos.productos.buscarPorSku('MIN-001');
    expect(con).toMatchObject({ stock: 0, stockMinimo: 8, porReabastecer: true });
    expect((await repos.productos.buscarPorSku('MIN-002')).stockMinimo).toBeNull();

    await repos.productos.actualizar(con.id, { stockMinimo: 12 });
    expect((await repos.productos.buscarPorSku('MIN-001')).stockMinimo).toBe(12);

    await repos.productos.actualizar(con.id, { nombre: 'Renombrado' });
    expect(await repos.productos.buscarPorSku('MIN-001')).toMatchObject({ nombre: 'Renombrado', stockMinimo: 12 });

    await repos.productos.actualizar(con.id, { stockMinimo: null });
    expect(await repos.productos.buscarPorSku('MIN-001')).toMatchObject({ nombre: 'Renombrado', stockMinimo: null, stock: 0 });
  });

  it('guardarMinimos fija el mínimo sin cambiar el stock, y buscarPorSkus lo devuelve', async () => {
    await crearCamisa(5);
    const mapa = await repos.productos.buscarPorSkus(['cam-001']);
    expect(mapa.get('cam-001').stockMinimo).toBeNull();
    await repos.productos.guardarMinimos([{ id: mapa.get('cam-001').id, stockMinimo: 7 }]);
    expect((await repos.productos.buscarPorSkus(['cam-001'])).get('cam-001')).toMatchObject({ stock: 5, stockMinimo: 7 });
  });

  it('buscarPorSkus y guardarStocks', async () => {
    await crearCamisa(5);
    const mapa = await repos.productos.buscarPorSkus(['cam-001', 'no-existe']);
    expect([...mapa.keys()]).toEqual(['cam-001']);
    await repos.productos.guardarStocks([{ id: mapa.get('cam-001').id, stock: 9 }]);
    expect(await stockDe('CAM-001')).toBe(9);
    expect(await repos.productos.buscarPorSkus([])).toEqual(new Map());
  });

  it('movimientos.insertarVarios inserta uno por elemento', async () => {
    await crearCamisa(0);
    const { id } = await repos.productos.buscarPorSku('CAM-001');
    const filas = await repos.movimientos.insertarVarios({ tipo: 'entrada', fecha: '2026-12-01', items: [{ productoId: id, cantidad: 7 }] });
    expect(filas).toEqual([{ id: expect.any(Number), productoId: id, tipo: 'entrada', cantidad: 7, fecha: '2026-12-01' }]);
    expect(await repos.movimientos.existeParaProducto(id)).toBe(true);
  });
});
