// Uso: npm run seed [-- --reset]
// Carga datos de ejemplo en la base de desarrollo (DATABASE_URL).
import { config } from './infrastructure/config.js';
import { pool } from './infrastructure/db/pool.js';
import { sembrar } from './infrastructure/seed/sembrar.js';

const entorno = process.env.NODE_ENV;
if (entorno === 'test' || entorno === 'production') {
  console.error(`El seed no se ejecuta con NODE_ENV=${entorno}: solo es para la base de desarrollo.`);
  process.exit(1);
}

const reset = process.argv.slice(2).includes('--reset');
const base = new URL(config.databaseUrl).pathname.slice(1);

try {
  const r = await sembrar({ reset });
  console.log(`Seed listo en "${base}": ${r.productos} productos, ${r.movimientos} movimientos, ${r.unidades} unidades en stock.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
