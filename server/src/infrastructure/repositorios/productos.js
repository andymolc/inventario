// Repositorio de productos (PostgreSQL). Devuelve entidades Producto.
import { Producto } from '../../domain/producto.js';

const SELECT_PRODUCTO = `
  SELECT p.id, p.sku, p.nombre, p.categoria_id AS "categoriaId", c.nombre AS categoria, p.stock,
         p.stock_minimo AS "stockMinimo"
  FROM productos p JOIN categorias c ON c.id = p.categoria_id`;

const aProducto = (fila) => new Producto(fila);

// Mapa clave de SKU (minúsculas) → { id, sku, nombre, stock, stockMinimo }.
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

    async crear({ sku, nombre, categoriaId, stockMinimo = null }) {
      await db.query('INSERT INTO productos (sku, nombre, categoria_id, stock_minimo) VALUES ($1, $2, $3, $4)', [
        sku,
        nombre,
        categoriaId,
        stockMinimo,
      ]);
    },

    // Solo cambia las columnas presentes en `cambios`. stockMinimo admite null (quitar el mínimo).
    async actualizar(id, cambios) {
      const columnas = { nombre: 'nombre', categoriaId: 'categoria_id', stockMinimo: 'stock_minimo' };
      const sets = [];
      const valores = [id];
      for (const [campo, columna] of Object.entries(columnas)) {
        if (cambios[campo] === undefined) continue;
        valores.push(cambios[campo]);
        sets.push(`${columna} = $${valores.length}`);
      }
      if (sets.length === 0) return;
      await db.query(`UPDATE productos SET ${sets.join(', ')}, actualizado_en = now() WHERE id = $1`, valores);
    },

    async eliminar(id) {
      await db.query('DELETE FROM productos WHERE id = $1', [id]);
    },

    // Bloquea la fila del producto hasta el fin de la transacción: dos movimientos
    // simultáneos sobre el mismo producto se ejecutan uno tras otro.
    async bloquearPorSku(sku) {
      const { rows } = await db.query(
        `SELECT id, sku, nombre, categoria_id AS "categoriaId", stock, stock_minimo AS "stockMinimo"
         FROM productos WHERE lower(sku) = lower($1) FOR UPDATE`,
        [sku],
      );
      return rows.length === 0 ? null : aProducto(rows[0]);
    },

    async buscarPorSkus(claves) {
      if (claves.length === 0) return new Map();
      const { rows } = await db.query(
        'SELECT id, sku, nombre, stock, stock_minimo AS "stockMinimo" FROM productos WHERE lower(sku) = ANY($1::text[]) ORDER BY id',
        [claves],
      );
      return porClave(rows);
    },

    // Bloquea en orden por id para que dos cargas simultáneas no se bloqueen entre sí.
    async bloquearPorSkus(claves) {
      if (claves.length === 0) return new Map();
      const { rows } = await db.query(
        'SELECT id, sku, nombre, stock, stock_minimo AS "stockMinimo" FROM productos WHERE lower(sku) = ANY($1::text[]) ORDER BY id FOR UPDATE',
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

    // minimos: [{ id, stockMinimo }]. No cambia el stock.
    async guardarMinimos(minimos) {
      for (const { id, stockMinimo } of minimos) {
        await db.query('UPDATE productos SET stock_minimo = $2, actualizado_en = now() WHERE id = $1', [id, stockMinimo]);
      }
    },
  };
}
