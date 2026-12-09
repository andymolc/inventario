import pg from 'pg';
import { config } from '../config.js';

// Devuelve las columnas DATE como texto 'YYYY-MM-DD', sin conversión de zona horaria.
pg.types.setTypeParser(pg.types.builtins.DATE, (valor) => valor);

export const pool = new pg.Pool({ connectionString: config.databaseUrl });

export function query(texto, valores) {
  return pool.query(texto, valores);
}

// Ejecuta fn(cliente) dentro de una transacción: commit si termina bien,
// rollback si lanza un error.
export async function conTransaccion(fn) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await fn(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}
