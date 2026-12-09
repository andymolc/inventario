import { crearRepositorios } from '../repositorios/index.js';

// Unidad de trabajo: ejecutar(fn) abre una transacción y llama a fn(repositorios)
// con repositorios ligados a ella. Commit si fn termina bien, rollback si lanza.
export function crearUnidadDeTrabajo(pool) {
  return {
    async ejecutar(fn) {
      const cliente = await pool.connect();
      try {
        await cliente.query('BEGIN');
        const resultado = await fn(crearRepositorios(cliente));
        await cliente.query('COMMIT');
        return resultado;
      } catch (error) {
        await cliente.query('ROLLBACK');
        throw error;
      } finally {
        cliente.release();
      }
    },
  };
}
