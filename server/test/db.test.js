import { describe, expect, it } from 'vitest';
import { config } from '../src/infrastructure/config.js';
import { conTransaccion, query } from '../src/infrastructure/db/pool.js';

describe('base de datos de pruebas', () => {
  it('usa DATABASE_URL_TEST', () => {
    expect(config.databaseUrl).toBe(process.env.DATABASE_URL_TEST);
    expect(config.databaseUrl).toMatch(/inventario_test$/);
  });

  it('tiene las cinco categorías iniciales', async () => {
    const { rows } = await query('SELECT nombre FROM categorias ORDER BY id');
    expect(rows.map((r) => r.nombre)).toEqual(['telas', 'camisas', 'pantalones', 'zapatos', 'sombreros']);
  });

  it('conTransaccion hace rollback si hay un error', async () => {
    await expect(
      conTransaccion(async (cliente) => {
        await cliente.query("INSERT INTO productos (sku, nombre, categoria_id) VALUES ('TX-1', 'x', 1)");
        throw new Error('falla a propósito');
      }),
    ).rejects.toThrow('falla a propósito');
    const { rows } = await query('SELECT count(*)::int AS n FROM productos');
    expect(rows[0].n).toBe(0);
  });
});
