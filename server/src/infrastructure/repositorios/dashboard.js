// Consultas del dashboard (PostgreSQL). El SQL es la consulta: no hay reglas de dominio que extraer.
export function crearRepositorioDashboard(db) {
  return {
    // Unidades en stock por categoría (todas, aunque no tengan productos).
    async unidadesPorCategoria() {
      const { rows } = await db.query(`
    SELECT c.id, c.nombre, COALESCE(SUM(p.stock), 0)::bigint AS unidades
    FROM categorias c LEFT JOIN productos p ON p.categoria_id = c.id
    GROUP BY c.id ORDER BY c.id`);
      return rows.map((r) => ({ ...r, unidades: Number(r.unidades) }));
    },

    // Top 10 por unidades de salida en los últimos N días, contando hoy.
    async rotacion({ hoy, dias }) {
      const { rows } = await db.query(
        `SELECT p.sku, p.nombre, c.nombre AS categoria, p.stock, SUM(m.cantidad)::bigint AS unidades
     FROM movimientos m
     JOIN productos p ON p.id = m.producto_id
     JOIN categorias c ON c.id = p.categoria_id
     WHERE m.tipo = 'salida' AND m.fecha BETWEEN $1::date - ($2::int - 1) AND $1::date
     GROUP BY p.id, c.nombre
     ORDER BY unidades DESC, p.sku ASC
     LIMIT 10`,
        [hoy, dias],
      );
      return rows.map((r) => ({ ...r, unidades: Number(r.unidades) }));
    },

    // Productos con stock > 0 sin salidas en los últimos M días. La referencia es la
    // última salida o, si nunca tuvo, su primer movimiento.
    async estancados({ hoy, dias }) {
      const { rows } = await db.query(
        `WITH referencia AS (
       SELECT mv.producto_id,
              MAX(mv.fecha) FILTER (WHERE mv.tipo = 'salida') AS ultima_salida,
              MIN(mv.fecha) AS primer_movimiento
       FROM movimientos mv GROUP BY mv.producto_id
     )
     SELECT p.sku, p.nombre, c.nombre AS categoria, p.stock,
            r.ultima_salida AS "ultimaSalida",
            ($1::date - COALESCE(r.ultima_salida, r.primer_movimiento)) AS dias
     FROM productos p
     JOIN referencia r ON r.producto_id = p.id
     JOIN categorias c ON c.id = p.categoria_id
     WHERE p.stock > 0 AND $1::date - COALESCE(r.ultima_salida, r.primer_movimiento) >= $2::int
     ORDER BY dias DESC, p.sku ASC`,
        [hoy, dias],
      );
      return rows;
    },

    // Productos con mínimo y stock en o por debajo de él. El orden por urgencia lo da el dominio.
    async reabastecer() {
      const { rows } = await db.query(`
    SELECT p.sku, p.nombre, c.nombre AS categoria, p.stock, p.stock_minimo AS "stockMinimo"
    FROM productos p JOIN categorias c ON c.id = p.categoria_id
    WHERE p.stock_minimo IS NOT NULL AND p.stock <= p.stock_minimo`);
      return rows;
    },
  };
}
