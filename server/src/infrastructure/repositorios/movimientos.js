// Repositorio de movimientos (PostgreSQL).
export function crearRepositorioMovimientos(db) {
  return {
    async insertar({ productoId, tipo, cantidad, fecha }) {
      const { rows } = await db.query(
        `INSERT INTO movimientos (producto_id, tipo, cantidad, fecha) VALUES ($1, $2, $3, $4)
         RETURNING id, tipo, cantidad, fecha, creado_en AS "creadoEn"`,
        [productoId, tipo, cantidad, fecha],
      );
      return rows[0];
    },

    // Inserta un movimiento por elemento de items: [{ productoId, cantidad }].
    async insertarVarios({ tipo, fecha, items }) {
      const { rows } = await db.query(
        `INSERT INTO movimientos (producto_id, tipo, cantidad, fecha)
         SELECT producto_id, $3, cantidad, $4
         FROM unnest($1::int[], $2::int[]) AS t(producto_id, cantidad)
         RETURNING id, producto_id AS "productoId", tipo, cantidad, fecha`,
        [items.map((i) => i.productoId), items.map((i) => i.cantidad), tipo, fecha],
      );
      return rows;
    },

    async historial(productoId) {
      const { rows } = await db.query(
        `SELECT id, tipo, cantidad, fecha, creado_en AS "creadoEn"
         FROM movimientos WHERE producto_id = $1
         ORDER BY fecha DESC, creado_en DESC, id DESC`,
        [productoId],
      );
      return rows;
    },

    async existeParaProducto(productoId) {
      const { rowCount } = await db.query('SELECT 1 FROM movimientos WHERE producto_id = $1 LIMIT 1', [productoId]);
      return rowCount > 0;
    },
  };
}
