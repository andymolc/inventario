import { Router } from 'express';
import { z } from 'zod';
import { hoyNegocio } from '../config.js';
import { conTransaccion } from '../db.js';
import { conflicto, noEncontrado } from '../errores.js';

export const movimientosRouter = Router();

const MAX_ENTERO = 2_147_483_647;

function esFechaReal(texto) {
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
}

const esquemaMovimiento = z.object({
  sku: z.string({ error: 'El SKU es obligatorio' }).trim().min(1, { error: 'El SKU es obligatorio' }),
  tipo: z.enum(['entrada', 'salida'], { error: 'El tipo debe ser entrada o salida' }),
  cantidad: z
    .number({ error: 'La cantidad debe ser un número entero mayor que 0' })
    .int({ error: 'La cantidad debe ser un número entero mayor que 0' })
    .positive({ error: 'La cantidad debe ser un número entero mayor que 0' })
    .max(MAX_ENTERO, { error: 'La cantidad es demasiado grande' }),
  fecha: z
    .string({ error: 'La fecha debe tener el formato AAAA-MM-DD' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'La fecha debe tener el formato AAAA-MM-DD' })
    .refine(esFechaReal, { error: 'La fecha no es válida' })
    .refine((f) => f <= hoyNegocio(), { error: 'La fecha no puede ser posterior a hoy' })
    .optional(),
});

movimientosRouter.post('/', async (req, res) => {
  const datos = esquemaMovimiento.parse(req.body ?? {});
  const fecha = datos.fecha ?? hoyNegocio();
  const delta = datos.tipo === 'entrada' ? datos.cantidad : -datos.cantidad;

  const resultado = await conTransaccion(async (cliente) => {
    // El UPDATE condicional bloquea la fila del producto: dos salidas
    // simultáneas se ejecutan una tras otra y la segunda ve el stock ya descontado.
    const actualizado = await cliente.query(
      `UPDATE productos SET stock = stock + $2, actualizado_en = now()
       WHERE lower(sku) = lower($1) AND stock + $2 >= 0
       RETURNING id, sku, stock`,
      [datos.sku, delta],
    );

    if (actualizado.rowCount === 0) {
      const existente = await cliente.query('SELECT stock FROM productos WHERE lower(sku) = lower($1)', [datos.sku]);
      if (existente.rowCount === 0) throw noEncontrado(`No existe un producto con SKU ${datos.sku}`);
      const disponible = existente.rows[0].stock;
      throw conflicto(
        'STOCK_INSUFICIENTE',
        `Stock insuficiente: hay ${disponible} disponibles y se pidió una salida de ${datos.cantidad}`,
        { disponible },
      );
    }

    const producto = actualizado.rows[0];
    const insertado = await cliente.query(
      `INSERT INTO movimientos (producto_id, tipo, cantidad, fecha) VALUES ($1, $2, $3, $4)
       RETURNING id, tipo, cantidad, fecha, creado_en AS "creadoEn"`,
      [producto.id, datos.tipo, datos.cantidad, fecha],
    );
    return { movimiento: { ...insertado.rows[0], sku: producto.sku }, stock: producto.stock };
  });

  res.status(201).json(resultado);
});
