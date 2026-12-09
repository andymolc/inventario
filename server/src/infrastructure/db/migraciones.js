import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';

const dir = fileURLToPath(new URL('../../../migrations', import.meta.url));

// Aplica (up) o revierte (down) migraciones sobre la base indicada.
// Por defecto "down" revierte solo la última migración.
export function migrar(databaseUrl, { direction = 'up', count, log = console.log } = {}) {
  return runner({
    databaseUrl,
    dir,
    direction,
    count: count ?? (direction === 'down' ? 1 : Infinity),
    migrationsTable: 'pgmigrations',
    singleTransaction: true,
    log,
  });
}
