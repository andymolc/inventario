// Repositorio de productos (PostgreSQL). Devuelve entidades Producto.
import { Producto } from '../../domain/producto.js';

const SELECT_PRODUCTO = `
  SELECT p.id, p.sku, p.nombre, p.categoria_id AS "categoriaId", c.nombre AS categoria, p.stock
  FROM productos p JOIN categorias c ON c.id = p.categoria_id`;

const aProducto = (fila) => new Producto(fila);

// Mapa clave de SKU (minúsculas) → { id, sku, nombre, stock }.
const porClave = (filas) => new Map(filas.map((p) => [p.sku.toLowerCase(), p]));

export function crearRepositorioProductos(db) {
  return {
    async listar({ categoriaId } = {}) {
      const { rows } =
        categoriaId === undefined
          ? await db.query(`${SELECT_PRODUCTO} ORDER BY p.sku`)
          : await db.query(`${SELECT_PRODUCTO} WHERE p.categoria_id = $1 ORDER BY p.sku`, [categoriaId]);
      return rows.map(aProducto);
    },

    async buscarPorSku(sku) {
      const { rows } = await db.query(`${SELECT_PRODUCTO} WHERE lower(p.sku) = lower($1)`, [sku]);
      return rows.length === 0 ? null : aProducto(rows[0]);
    },

    async existeSku(sku) {
      const { rowCount } = await db.query('SELECT 1 FROM productos WHERE lower(sku) = lower($1)', [sku]);
      return rowCount > 0;
    },

    async crear({ sku, nombre, categoriaId }) {
      await db.query('INSERT INTO productos (sku, nombre, categoria_id) VALUES ($1, $2, $3)', [sku, nombre, categoriaId]);
    },

    async actualizar(id, { nombre, categoriaId }) {
      await db.query(
        `UPDATE productos
         SET nombre = COALESCE($2, nombre), categoria_id = COALESCE($3, categoria_id), actualizado_en = now()
         WHERE id = $1`,
        [id, nombre ?? null, categoriaId ?? null],
      );
    },

    async eliminar(id) {
      await db.query('DELETE FROM productos WHERE id = $1', [id]);
    },

    // Bloquea la fila del producto hasta el fin de la transacción: dos movimientos
    // simultáneos sobre el mismo producto se ejecutan uno tras otro.
    async bloquearPorSku(sku) {
      const { rows } = await db.query(
        `SELECT id, sku, nombre, categoria_id AS "categoriaId", stock
         FROM productos WHERE lower(sku) = lower($1) FOR UPDATE`,
        [sku],
      );
      return rows.length === 0 ? null : aProducto(rows[0]);
    },

    async buscarPorSkus(claves) {
      if (claves.length === 0) return new Map();
      const { rows } = await db.query(
        'SELECT id, sku, nombre, stock FROM productos WHERE lower(sku) = ANY($1::text[]) ORDER BY id',
        [claves],
      );
      return porClave(rows);
    },

    // Bloquea en orden por id para que dos cargas simultáneas no se bloqueen entre sí.
    async bloquearPorSkus(claves) {
      if (claves.length === 0) return new Map();
      const { rows } = await db.query(
        'SELECT id, sku, nombre, stock FROM productos WHERE lower(sku) = ANY($1::text[]) ORDER BY id FOR UPDATE',
        [claves],
      );
      return porClave(rows);
    },

    async guardarStock(producto) {
      await db.query('UPDATE productos SET stock = $2, actualizado_en = now() WHERE id = $1', [producto.id, producto.stock]);
    },

    // stocks: [{ id, stock }]
    async guardarStocks(stocks) {
      for (const { id, stock } of stocks) {
        await db.query('UPDATE productos SET stock = $2, actualizado_en = now() WHERE id = $1', [id, stock]);
      }
    },
  };
}
