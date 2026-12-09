import { z } from 'zod';
import { hoyNegocio } from '../config.js';

function esFechaReal(texto) {
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
}

// Fecha YYYY-MM-DD real y no posterior a hoy (zona horaria del negocio).
// Opcional: si falta, quien la use debe tomar hoyNegocio().
export const esquemaFecha = z
  .string({ error: 'La fecha debe tener el formato AAAA-MM-DD' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'La fecha debe tener el formato AAAA-MM-DD' })
  .refine(esFechaReal, { error: 'La fecha no es válida' })
  .refine((f) => f <= hoyNegocio(), { error: 'La fecha no puede ser posterior a hoy' })
  .optional();
