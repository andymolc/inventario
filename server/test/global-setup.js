// Aplica las migraciones pendientes sobre inventario_test antes de los tests.
// La base debe existir (createdb inventario_test); este paso no la crea.
process.env.VITEST = 'true';
const { config } = await import('../src/infrastructure/config.js');
const { migrar } = await import('../src/infrastructure/db/migraciones.js');

export default async function () {
  await migrar(config.databaseUrl, { log: () => {} });
}
