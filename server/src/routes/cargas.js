import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { hoyNegocio } from '../config.js';
import { conTransaccion, pool } from '../db.js';
import { ErrorApi, conflicto, validacion } from '../errores.js';
import { leerArchivo, MAX_BYTES, MAX_FILAS } from '../cargas/leerArchivo.js';
import { validarCarga } from '../cargas/validar.js';
import { esquemaFecha } from '../validacion/fecha.js';

export const cargasRouter = Router();

const PLANTILLA = 'sku,cantidad\nCAM-001-M-BLA,10\n';

const subida = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } });

const esquemaTipo = z.enum(['entrada', 'salida'], { error: 'El tipo debe ser entrada (Carga) o salida (Descarga)' });

const esquemaVistaPrevia = z.object({
  tipo: esquemaTipo,
  fecha: z.preprocess((v) => (v === '' ? undefined : v), esquemaFecha),
});

const esquemaAplicar = z.object({
  tipo: esquemaTipo,
  fecha: esquemaFecha,
  filas: z
    .array(
      z.object({
        fila: z.number().int().positive(),
        sku: z.string(),
        cantidad: z.union([z.number(), z.string()]),
      }),
      { error: 'Faltan las filas de la carga' },
    )
    .min(1, { error: 'La carga no tiene filas' })
    .max(MAX_FILAS, { error: `La carga admite como máximo ${MAX_FILAS} filas` }),
});

// Quita el dato interno de grupos antes de responder.
const vistaPublica = ({ filas, resumen }) => ({ filas, resumen });

cargasRouter.get('/plantilla', (req, res) => {
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="plantilla-carga.csv"');
  res.send(PLANTILLA);
});

cargasRouter.post('/vista-previa', subida.single('archivo'), async (req, res) => {
  if (!req.file) throw validacion('Falta el archivo', [{ campo: 'archivo', mensaje: 'Elige un archivo CSV o Excel' }]);
  const { tipo, fecha } = esquemaVistaPrevia.parse(req.body ?? {});
  const { formato, filas } = await leerArchivo(req.file.buffer, req.file.originalname);
  const vista = await validarCarga(pool, { tipo, filas });
  res.json({ tipo, fecha: fecha ?? hoyNegocio(), formato, ...vistaPublica(vista) });
});

cargasRouter.post('/aplicar', async (req, res) => {
  const { tipo, fecha: fechaPedida, filas } = esquemaAplicar.parse(req.body ?? {});
  const fecha = fechaPedida ?? hoyNegocio();

  const resultado = await conTransaccion(async (cliente) => {
    // Bloquea los productos (en orden por id) y revalida contra el stock vigente.
    const vista = await validarCarga(cliente, { tipo, filas, bloquear: true });
    if (vista.resumen.conErrores > 0) {
      throw conflicto(
        'CARGA_CON_ERRORES',
        'La carga tiene errores y no se aplicó ningún movimiento. Corrige el archivo y vuelve a subirlo.',
        vistaPublica(vista),
      );
    }

    for (const g of vista.grupos) {
      await cliente.query('UPDATE productos SET stock = stock + $2, actualizado_en = now() WHERE id = $1', [
        g.productoId,
        g.delta,
      ]);
    }
    const { rows } = await cliente.query(
      `INSERT INTO movimientos (producto_id, tipo, cantidad, fecha)
       SELECT producto_id, $3, cantidad, $4
       FROM unnest($1::int[], $2::int[]) AS t(producto_id, cantidad)
       RETURNING id, producto_id, tipo, cantidad, fecha`,
      [vista.grupos.map((g) => g.productoId), vista.grupos.map((g) => g.total), tipo, fecha],
    );
    const skuPorId = new Map(vista.grupos.map((g) => [g.productoId, g.sku]));
    return {
      registrados: rows.length,
      tipo,
      fecha,
      movimientos: rows.map(({ producto_id: id, ...m }) => ({ ...m, sku: skuPorId.get(id) })),
    };
  });

  res.status(201).json(resultado);
});

// Traduce los errores de multer (por ejemplo, archivo demasiado grande).
// eslint-disable-next-line no-unused-vars
export function erroresSubida(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new ErrorApi(400, 'ARCHIVO_DEMASIADO_GRANDE', 'El archivo supera el máximo de 2 MB'));
    }
    return next(new ErrorApi(400, 'ARCHIVO_INVALIDO', 'Solo se puede subir un archivo, en el campo "archivo"'));
  }
  return next(err);
}
