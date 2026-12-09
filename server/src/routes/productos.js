import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { ErrorApi, conflicto, noEncontrado, validacion } from '../errores.js';

export const productosRouter = Router();

const SELECT_PRODUCTO = `
  SELECT p.id, p.sku, p.nombre, p.categoria_id AS "categoriaId", c.nombre AS categoria, p.stock
  FROM productos p JOIN categorias c ON c.id = p.categoria_id`;

const textoObligatorio = (campo) =>
  z
    .string({ error: `${campo} es obligatorio` })
    .trim()
    .min(1, { error: `${campo} no puede estar vacío` });

const categoriaId = z.coerce
  .number({ error: 'La categoría es obligatoria' })
  .int({ error: 'La categoría no es válida' })
  .positive({ error: 'La categoría no es válida' });

const esquemaAlta = z.object({
  sku: textoObligatorio('El SKU'),
  nombre: textoObligatorio('El nombre'),
  categoriaId: z.preprocess((v) => (v === '' || v === null ? undefined : v), categoriaId),
});

const esquemaEdicion = z.object({
  nombre: textoObligatorio('El nombre').optional(),
  categoriaId: categoriaId.optional(),
});

const stockNoEditable = () =>
  new ErrorApi(400, 'STOCK_NO_EDITABLE', 'El stock no se puede fijar ni editar: solo cambia con movimientos');

async function verificarCategoria(id) {
  const { rowCount } = await query('SELECT 1 FROM categorias WHERE id = $1', [id]);
  if (rowCount === 0) {
    throw validacion('La categoría no existe', [{ campo: 'categoriaId', mensaje: 'La categoría no existe' }]);
  }
}

export async function buscarProducto(sku) {
  const { rows } = await query(`${SELECT_PRODUCTO} WHERE lower(p.sku) = lower($1)`, [sku]);
  if (rows.length === 0) throw noEncontrado(`No existe un producto con SKU ${sku}`);
  return rows[0];
}

productosRouter.get('/', async (req, res) => {
  const filtro = req.query.categoriaId;
  if (filtro === undefined || filtro === '') {
    const { rows } = await query(`${SELECT_PRODUCTO} ORDER BY p.sku`);
    return res.json(rows);
  }
  const id = categoriaId.parse(filtro);
  const { rows } = await query(`${SELECT_PRODUCTO} WHERE p.categoria_id = $1 ORDER BY p.sku`, [id]);
  res.json(rows);
});

productosRouter.get('/:sku', async (req, res) => {
  res.json(await buscarProducto(req.params.sku));
});

productosRouter.get('/:sku/movimientos', async (req, res) => {
  const producto = await buscarProducto(req.params.sku);
  const { rows } = await query(
    `SELECT id, tipo, cantidad, fecha, creado_en AS "creadoEn"
     FROM movimientos WHERE producto_id = $1
     ORDER BY fecha DESC, creado_en DESC, id DESC`,
    [producto.id],
  );
  res.json(rows);
});

productosRouter.post('/', async (req, res) => {
  const cuerpo = req.body ?? {};
  if ('stock' in cuerpo && cuerpo.stock !== 0) throw stockNoEditable();
  const datos = esquemaAlta.parse(cuerpo);
  await verificarCategoria(datos.categoriaId);

  const { rowCount } = await query('SELECT 1 FROM productos WHERE lower(sku) = lower($1)', [datos.sku]);
  if (rowCount > 0) throw conflicto('SKU_DUPLICADO', `Ya existe un producto con SKU ${datos.sku}`);

  await query('INSERT INTO productos (sku, nombre, categoria_id) VALUES ($1, $2, $3)', [
    datos.sku,
    datos.nombre,
    datos.categoriaId,
  ]);
  res.status(201).json(await buscarProducto(datos.sku));
});

productosRouter.patch('/:sku', async (req, res) => {
  const cuerpo = req.body ?? {};
  const actual = await buscarProducto(req.params.sku);
  if ('stock' in cuerpo) throw stockNoEditable();
  if ('sku' in cuerpo && String(cuerpo.sku).trim().toLowerCase() !== actual.sku.toLowerCase()) {
    throw new ErrorApi(400, 'SKU_NO_EDITABLE', 'El SKU no se puede modificar');
  }
  const datos = esquemaEdicion.parse(cuerpo);
  if (datos.categoriaId !== undefined) await verificarCategoria(datos.categoriaId);

  await query(
    `UPDATE productos
     SET nombre = COALESCE($2, nombre), categoria_id = COALESCE($3, categoria_id), actualizado_en = now()
     WHERE id = $1`,
    [actual.id, datos.nombre ?? null, datos.categoriaId ?? null],
  );
  res.json(await buscarProducto(actual.sku));
});

productosRouter.delete('/:sku', async (req, res) => {
  const actual = await buscarProducto(req.params.sku);
  const { rowCount } = await query('SELECT 1 FROM movimientos WHERE producto_id = $1 LIMIT 1', [actual.id]);
  if (rowCount > 0) {
    throw conflicto(
      'PRODUCTO_CON_MOVIMIENTOS',
      `No se puede eliminar ${actual.sku}: tiene movimientos registrados`,
    );
  }
  await query('DELETE FROM productos WHERE id = $1', [actual.id]);
  res.status(204).end();
});
