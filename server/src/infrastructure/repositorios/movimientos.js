// Repositorio de movimientos (PostgreSQL).
export function crearRepositorioMovimientos(db) {
  return {
    // usuarioId: autor del movimiento (null solo para datos sin autor, como el seed).
    async insertar({ productoId, tipo, cantidad, fecha, usuarioId = null }) {
      const { rows } = await db.query(
        `INSERT INTO movimientos (producto_id, tipo, cantidad, fecha, usuario_id) VALUES ($1, $2, $3, $4, $5)
         RETURNING id, tipo, cantidad, fecha, creado_en AS "creadoEn",
           (SELECT nombre FROM usuarios WHERE id = $5) AS usuario`,
        [productoId, tipo, cantidad, fecha, usuarioId],
      );
      return rows[0];
    },

    // Inserta un movimiento por elemento de items: [{ productoId, cantidad }].
    async insertarVarios({ tipo, fecha, items, usuarioId = null }) {
      const { rows } = await db.query(
        `INSERT INTO movimientos (producto_id, tipo, cantidad, fecha, usuario_id)
         SELECT producto_id, $3, cantidad, $4, $5
         FROM unnest($1::int[], $2::int[]) AS t(producto_id, cantidad)
         RETURNING id, producto_id AS "productoId", tipo, cantidad, fecha`,
        [items.map((i) => i.productoId), items.map((i) => i.cantidad), tipo, fecha, usuarioId],
      );
      return rows;
    },

    async historial(productoId) {
      const { rows } = await db.query(
        `SELECT m.id, m.tipo, m.cantidad, m.fecha, m.creado_en AS "creadoEn", u.nombre AS usuario
         FROM movimientos m LEFT JOIN usuarios u ON u.id = m.usuario_id
         WHERE m.producto_id = $1
         ORDER BY m.fecha DESC, m.creado_en DESC, m.id DESC`,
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
