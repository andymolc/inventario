import { Router } from 'express';
import { z } from 'zod';
import { hoyNegocio } from '../config.js';
import { query } from '../db.js';

export const dashboardRouter = Router();

const dias = (porDefecto) =>
  z.preprocess(
    (v) => (v === undefined || v === '' ? porDefecto : v),
    z.coerce
      .number({ error: 'Los días deben ser un número entero entre 1 y 365' })
      .int({ error: 'Los días deben ser un número entero entre 1 y 365' })
      .min(1, { error: 'Los días deben ser un número entero entre 1 y 365' })
      .max(365, { error: 'Los días deben ser un número entero entre 1 y 365' }),
  );

const esquemaRotacion = z.object({ dias: dias(30) });
const esquemaEstancados = z.object({ dias: dias(60) });

// Unidades en stock por categoría (todas, aunque no tengan productos) y total general.
dashboardRouter.get('/categorias', async (req, res) => {
  const { rows } = await query(`
    SELECT c.id, c.nombre, COALESCE(SUM(p.stock), 0)::bigint AS unidades
    FROM categorias c LEFT JOIN productos p ON p.categoria_id = c.id
    GROUP BY c.id ORDER BY c.id`);
  const categorias = rows.map((r) => ({ ...r, unidades: Number(r.unidades) }));
  res.json({ categorias, total: categorias.reduce((suma, c) => suma + c.unidades, 0) });
});

// Top 10 por unidades de salida en los últimos N días, contando hoy.
dashboardRouter.get('/rotacion', async (req, res) => {
  const { dias: n } = esquemaRotacion.parse(req.query);
  const hoy = hoyNegocio();
  const { rows } = await query(
    `SELECT p.sku, p.nombre, c.nombre AS categoria, p.stock, SUM(m.cantidad)::bigint AS unidades
     FROM movimientos m
     JOIN productos p ON p.id = m.producto_id
     JOIN categorias c ON c.id = p.categoria_id
     WHERE m.tipo = 'salida' AND m.fecha BETWEEN $1::date - ($2::int - 1) AND $1::date
     GROUP BY p.id, c.nombre
     ORDER BY unidades DESC, p.sku ASC
     LIMIT 10`,
    [hoy, n],
  );
  res.json({ dias: n, hasta: hoy, productos: rows.map((r) => ({ ...r, unidades: Number(r.unidades) })) });
});

// Productos con stock > 0 sin salidas en los últimos M días. La referencia es la
// última salida o, si nunca tuvo, su primer movimiento.
dashboardRouter.get('/estancados', async (req, res) => {
  const { dias: m } = esquemaEstancados.parse(req.query);
  const hoy = hoyNegocio();
  const { rows } = await query(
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
    [hoy, m],
  );
  res.json({ dias: m, hasta: hoy, productos: rows });
});
