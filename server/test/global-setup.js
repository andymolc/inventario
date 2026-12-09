// Aplica las migraciones pendientes sobre inventario_test antes de los tests y
// crea las cuentas de prueba con contraseñas aleatorias de esta ejecución.
// La base debe existir (createdb inventario_test); este paso no la crea.
import { randomBytes } from 'node:crypto';

process.env.VITEST = 'true';
const { config } = await import('../src/infrastructure/config.js');
const { migrar } = await import('../src/infrastructure/db/migraciones.js');

export const CUENTAS_PRUEBA = { admin: 'admin-test', operador: 'operador-test' };

export default async function ({ provide }) {
  await migrar(config.databaseUrl, { log: () => {} });

  const { pool } = await import('../src/infrastructure/db/pool.js');
  const { crearRepositorios } = await import('../src/infrastructure/repositorios/index.js');
  const { hasherArgon2 } = await import('../src/infrastructure/seguridad/hasherArgon2.js');
  try {
    // Base limpia de cuentas (y de los movimientos que las referencian).
    await pool.query('TRUNCATE sesiones, usuarios, movimientos, productos RESTART IDENTITY CASCADE');
    const { usuarios } = crearRepositorios(pool);
    const cuentas = {};
    for (const [rol, nombre] of Object.entries(CUENTAS_PRUEBA)) {
      const contrasena = randomBytes(18).toString('base64url');
      await usuarios.crear({ nombre, hash: await hasherArgon2.hash(contrasena), rol });
      cuentas[rol] = { nombre, contrasena };
    }
    provide('cuentasPrueba', cuentas);
  } finally {
    await pool.end();
  }
}
