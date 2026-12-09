import { afterAll, beforeEach } from 'vitest';
import { pool } from '../src/infrastructure/db/pool.js';

// Cada test parte de una base sin productos ni movimientos.
// Las categorías iniciales se conservan.
export async function limpiarBase() {
  await pool.query('TRUNCATE movimientos, productos RESTART IDENTITY CASCADE');
}

beforeEach(async () => {
  await limpiarBase();
});

afterAll(async () => {
  await pool.end();
});
