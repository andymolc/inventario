// Reglas de fechas de movimientos (formato YYYY-MM-DD).

export const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function esFechaReal(texto) {
  if (typeof texto !== 'string' || !FORMATO_FECHA.test(texto)) return false;
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
}

// Las fechas YYYY-MM-DD se comparan como texto.
export const esFutura = (fecha, hoy) => fecha > hoy;
