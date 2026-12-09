import { describe, expect, it } from 'vitest';
import { crearCatalogo } from '../../src/application/catalogo.js';
import { Conflicto, ErrorValidacion, NoEncontrado } from '../../src/domain/errores.js';
import { crearDobles, sinValidar } from './dobles.js';

function preparar(productos = [{ sku: 'CAM-001', nombre: 'Camisa' }]) {
  const d = crearDobles({ productos });
  return { ...d, catalogo: crearCatalogo(d.repos) };
}

describe('catálogo: alta', () => {
  it('crea con stock 0 y devuelve el producto con su categoría', async () => {
    const { catalogo } = preparar([]);
    const p = await catalogo.crearProducto({ sku: ' NUEVO ', nombre: ' Nuevo ', categoriaId: 2 }, sinValidar);
    expect(p).toMatchObject({ sku: 'NUEVO', nombre: 'Nuevo', categoria: 'camisas', stock: 0 });
  });

  it('categoría inexistente', async () => {
    const { catalogo } = preparar([]);
    await expect(catalogo.crearProducto({ sku: 'X', nombre: 'X', categoriaId: 99 }, sinValidar)).rejects.toMatchObject({
      constructor: ErrorValidacion,
      message: 'La categoría no existe',
      detalles: [{ campo: 'categoriaId', mensaje: 'La categoría no existe' }],
    });
  });

  it('SKU duplicado sin distinguir mayúsculas', async () => {
    const { catalogo } = preparar();
    await expect(catalogo.crearProducto({ sku: 'cam-001', nombre: 'X', categoriaId: 2 }, sinValidar)).rejects.toMatchObject({
      constructor: Conflicto,
      codigo: 'SKU_DUPLICADO',
      message: 'Ya existe un producto con SKU cam-001',
    });
  });

  it('no permite fijar stock (salvo 0), antes de validar la forma', async () => {
    const { catalogo } = preparar([]);
    const validar = () => {
      throw new Error('no debería validar');
    };
    await expect(catalogo.crearProducto({ stock: 5 }, validar)).rejects.toMatchObject({ codigo: 'STOCK_NO_EDITABLE' });
    await expect(catalogo.crearProducto({ sku: 'A', nombre: 'A', categoriaId: 2, stock: 0 }, sinValidar)).resolves.toMatchObject({ stock: 0 });
  });
});

describe('catálogo: edición y baja', () => {
  it('stock no editable y SKU no editable', async () => {
    const { catalogo } = preparar();
    await expect(catalogo.editarProducto('CAM-001', { stock: 1 }, sinValidar)).rejects.toMatchObject({ codigo: 'STOCK_NO_EDITABLE' });
    await expect(catalogo.editarProducto('CAM-001', { sku: 'OTRO' }, sinValidar)).rejects.toMatchObject({
      codigo: 'SKU_NO_EDITABLE',
      message: 'El SKU no se puede modificar',
    });
    await expect(catalogo.editarProducto('CAM-001', { sku: 'cam-001 ', nombre: 'Nueva' }, sinValidar)).resolves.toMatchObject({ nombre: 'Nueva' });
  });

  it('producto inexistente', async () => {
    const { catalogo } = preparar();
    await expect(catalogo.editarProducto('NO', {}, sinValidar)).rejects.toMatchObject({
      constructor: NoEncontrado,
      message: 'No existe un producto con SKU NO',
    });
  });

  it('no elimina un producto con movimientos', async () => {
    const { catalogo, repos, filas } = preparar();
    await repos.movimientos.insertar({ productoId: 1, tipo: 'entrada', cantidad: 1, fecha: '2026-12-01' });
    await expect(catalogo.eliminarProducto('CAM-001')).rejects.toMatchObject({
      codigo: 'PRODUCTO_CON_MOVIMIENTOS',
      message: 'No se puede eliminar CAM-001: tiene movimientos registrados',
    });
    expect(filas).toHaveLength(1);
  });

  it('elimina un producto sin movimientos', async () => {
    const { catalogo, filas } = preparar();
    await catalogo.eliminarProducto('cam-001');
    expect(filas).toHaveLength(0);
  });
});
