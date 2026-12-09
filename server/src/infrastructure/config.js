import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Carga el .env de la raíz del proyecto si existe. Las variables ya definidas
// en el entorno tienen prioridad.
const envPath = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const enTest = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';

function requerida(nombre) {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre}. Copia .env.example a .env y complétala.`);
  }
  return valor;
}

export const config = {
  databaseUrl: enTest ? requerida('DATABASE_URL_TEST') : requerida('DATABASE_URL'),
  port: Number(process.env.PORT ?? 3001),
  tzNegocio: process.env.TZ_NEGOCIO || Intl.DateTimeFormat().resolvedOptions().timeZone,
};
