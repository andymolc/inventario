// Esquemas zod de la entrada HTTP. Validan la forma de cada petición y producen
// los mensajes de los errores 400. Las reglas del negocio están en el dominio.
import { z } from 'zod';
import { MAX_FILAS } from '../../domain/carga.js';
import { esFechaReal, FORMATO_FECHA } from '../../domain/fecha.js';
import { MAX_ENTERO, TIPOS } from '../../domain/movimiento.js';
import { MENSAJE_MINIMO_INVALIDO } from '../../domain/reabastecimiento.js';

/** @param {import('../../application/puertos.js').Reloj} reloj */
export function crearEsquemas(reloj) {
  // Fecha YYYY-MM-DD real y no posterior a hoy (zona horaria del negocio).
  // Opcional: si falta, el caso de uso toma la fecha del reloj.
  const fecha = z
    .string({ error: 'La fecha debe tener el formato AAAA-MM-DD' })
    .regex(FORMATO_FECHA, { error: 'La fecha debe tener el formato AAAA-MM-DD' })
    .refine(esFechaReal, { error: 'La fecha no es válida' })
    .refine((f) => f <= reloj.hoy(), { error: 'La fecha no puede ser posterior a hoy' })
    .optional();

  const textoObligatorio = (campo) =>
    z
      .string({ error: `${campo} es obligatorio` })
      .trim()
      .min(1, { error: `${campo} no puede estar vacío` });

  const categoriaId = z.coerce
    .number({ error: 'La categoría es obligatoria' })
    .int({ error: 'La categoría no es válida' })
    .positive({ error: 'La categoría no es válida' });

  // Stock mínimo opcional: entero >= 0, o null para "sin mínimo".
  const stockMinimo = z
    .number({ error: MENSAJE_MINIMO_INVALIDO })
    .int({ error: MENSAJE_MINIMO_INVALIDO })
    .min(0, { error: MENSAJE_MINIMO_INVALIDO })
    .max(MAX_ENTERO, { error: 'El stock mínimo es demasiado grande' })
    .nullable()
    .optional();

  const alta = z.object({
    sku: textoObligatorio('El SKU'),
    nombre: textoObligatorio('El nombre'),
    categoriaId: z.preprocess((v) => (v === '' || v === null ? undefined : v), categoriaId),
    stockMinimo,
  });

  // stockMinimo ausente no cambia el mínimo; null lo quita.
  const edicion = z.object({
    nombre: textoObligatorio('El nombre').optional(),
    categoriaId: categoriaId.optional(),
    stockMinimo,
  });

  const cantidadMovimiento = z
    .number({ error: 'La cantidad debe ser un número entero mayor que 0' })
    .int({ error: 'La cantidad debe ser un número entero mayor que 0' })
    .positive({ error: 'La cantidad debe ser un número entero mayor que 0' })
    .max(MAX_ENTERO, { error: 'La cantidad es demasiado grande' });

  const movimiento = z.object({
    sku: z.string({ error: 'El SKU es obligatorio' }).trim().min(1, { error: 'El SKU es obligatorio' }),
    tipo: z.enum(TIPOS, { error: 'El tipo debe ser entrada o salida' }),
    cantidad: cantidadMovimiento,
    fecha,
  });

  const tipoCarga = z.enum(TIPOS, { error: 'El tipo debe ser entrada (Carga) o salida (Descarga)' });

  const vistaPrevia = z.object({
    tipo: tipoCarga,
    fecha: z.preprocess((v) => (v === '' ? undefined : v), fecha),
  });

  const aplicarCarga = z.object({
    tipo: tipoCarga,
    fecha,
    filas: z
      .array(
        z.object({
          fila: z.number().int().positive(),
          sku: z.string(),
          cantidad: z.union([z.number(), z.string()]),
          // Solo si el archivo tenía la columna; '' no cambia el mínimo. El dominio la valida.
          stockMinimo: z.union([z.number(), z.string()]).optional(),
        }),
        { error: 'Faltan las filas de la carga' },
      )
      .min(1, { error: 'La carga no tiene filas' })
      .max(MAX_FILAS, { error: `La carga admite como máximo ${MAX_FILAS} filas` }),
  });

  const dias = (porDefecto) =>
    z.preprocess(
      (v) => (v === undefined || v === '' ? porDefecto : v),
      z.coerce
        .number({ error: 'Los días deben ser un número entero entre 1 y 365' })
        .int({ error: 'Los días deben ser un número entero entre 1 y 365' })
        .min(1, { error: 'Los días deben ser un número entero entre 1 y 365' })
        .max(365, { error: 'Los días deben ser un número entero entre 1 y 365' }),
    );

  return {
    categoriaId,
    alta,
    edicion,
    movimiento,
    vistaPrevia,
    aplicarCarga,
    rotacion: z.object({ dias: dias(30) }),
    estancados: z.object({ dias: dias(60) }),
  };
}
