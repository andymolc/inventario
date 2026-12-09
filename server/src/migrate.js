// Uso: npm run migrate [up|down] [cantidad]
import { config } from './infrastructure/config.js';
import { migrar } from './infrastructure/db/migraciones.js';

const [direction = 'up', cantidad] = process.argv.slice(2);
if (!['up', 'down'].includes(direction)) {
  console.error('Uso: npm run migrate [up|down] [cantidad]');
  process.exit(1);
}

try {
  await migrar(config.databaseUrl, {
    direction,
    count: cantidad === undefined ? undefined : Number(cantidad),
  });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
