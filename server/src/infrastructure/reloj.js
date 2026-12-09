import { config } from './config.js';

// Fecha de hoy (YYYY-MM-DD) en la zona horaria del negocio.
export function hoyNegocio(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: config.tzNegocio,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora);
}
