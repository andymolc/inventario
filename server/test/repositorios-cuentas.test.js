// Repositorios de usuarios y sesiones contra inventario_test.
import { afterEach, describe, expect, it } from 'vitest';
import { pool, query } from '../src/infrastructure/db/pool.js';
import { crearRepositorios } from '../src/infrastructure/repositorios/index.js';

const repos = crearRepositorios(pool);
// Prefijo propio: las cuentas de los demás tests no se tocan.
const PREFIJO = 'repo-test-';

afterEach(async () => {
  await query(`DELETE FROM usuarios WHERE nombre LIKE '${PREFIJO}%'`);
});

const nuevo = (nombre, rol = 'operador') => repos.usuarios.crear({ nombre: PREFIJO + nombre, hash: 'h', rol });

describe('repositorio de usuarios', () => {
  it('crea y busca sin distinguir mayúsculas', async () => {
    const creado = await nuevo('Ana', 'admin');
    expect(creado).toMatchObject({ nombre: `${PREFIJO}Ana`, rol: 'admin' });
    expect(creado).not.toHaveProperty('hash');
    const encontrado = await repos.usuarios.buscarPorNombre(`${PREFIJO}ANA`.toUpperCase());
    expect(encontrado).toEqual({ id: creado.id, nombre: `${PREFIJO}Ana`, rol: 'admin', hash: 'h' });
    expect(await repos.usuarios.buscarPorNombre(`${PREFIJO}nadie`)).toBeNull();
  });

  it('el nombre es único sin distinguir mayúsculas', async () => {
    await nuevo('ana');
    await expect(nuevo('ANA')).rejects.toMatchObject({ code: '23505', constraint: 'usuarios_nombre_unico' });
  });

  it('el rol debe ser admin u operador', async () => {
    await expect(nuevo('x', 'jefe')).rejects.toMatchObject({ code: '23514', constraint: 'usuarios_rol_valido' });
  });

  it('contar', async () => {
    const antes = await repos.usuarios.contar();
    await nuevo('a');
    expect(await repos.usuarios.contar()).toBe(antes + 1);
  });
});

describe('repositorio de sesiones', () => {
  const t0 = new Date('2000-01-01T08:00:00Z');
  const t8 = new Date('2000-01-01T16:00:00Z');

  it('buscarVigente devuelve el usuario solo antes del vencimiento', async () => {
    const u = await nuevo('luis');
    await repos.sesiones.crear({ tokenHash: `${PREFIJO}h1`, usuarioId: u.id, creadaEn: t0, expiraEn: t8 });
    const vigente = await repos.sesiones.buscarVigente(`${PREFIJO}h1`, new Date('2000-01-01T15:59:00Z'));
    expect(vigente).toMatchObject({ id: u.id, nombre: `${PREFIJO}luis`, rol: 'operador' });
    expect(vigente.expiraEn.toISOString()).toBe(t8.toISOString());
    expect(await repos.sesiones.buscarVigente(`${PREFIJO}h1`, t8)).toBeNull();
    expect(await repos.sesiones.buscarVigente(`${PREFIJO}otra`, t0)).toBeNull();
  });

  it('borrar invalida la sesión', async () => {
    const u = await nuevo('luis');
    await repos.sesiones.crear({ tokenHash: `${PREFIJO}h2`, usuarioId: u.id, creadaEn: t0, expiraEn: t8 });
    await repos.sesiones.borrar(`${PREFIJO}h2`);
    expect(await repos.sesiones.buscarVigente(`${PREFIJO}h2`, t0)).toBeNull();
  });

  it('borrarVencidas elimina solo las vencidas', async () => {
    const u = await nuevo('luis');
    await repos.sesiones.crear({ tokenHash: `${PREFIJO}vieja`, usuarioId: u.id, creadaEn: t0, expiraEn: t8 });
    await repos.sesiones.crear({
      tokenHash: `${PREFIJO}nueva`,
      usuarioId: u.id,
      creadaEn: t8,
      expiraEn: new Date('2000-01-02T00:00:00Z'),
    });
    await repos.sesiones.borrarVencidas(new Date('2000-01-01T17:00:00Z'));
    const { rows } = await query(`SELECT token_hash FROM sesiones WHERE token_hash LIKE '${PREFIJO}%'`);
    expect(rows.map((r) => r.token_hash)).toEqual([`${PREFIJO}nueva`]);
  });

  it('borrar un usuario borra sus sesiones', async () => {
    const u = await nuevo('luis');
    await repos.sesiones.crear({ tokenHash: `${PREFIJO}h3`, usuarioId: u.id, creadaEn: t0, expiraEn: t8 });
    await query('DELETE FROM usuarios WHERE id = $1', [u.id]);
    expect((await query(`SELECT count(*)::int AS n FROM sesiones WHERE token_hash = '${PREFIJO}h3'`)).rows[0].n).toBe(0);
  });
});

describe('autor en movimientos', () => {
  it('insertar devuelve el nombre del autor y el historial lo muestra, o null sin autor', async () => {
    const u = await nuevo('autor');
    await repos.productos.crear({ sku: 'CAM-001', nombre: 'Camisa', categoriaId: 2 });
    const { rows } = await query("SELECT id FROM productos WHERE sku = 'CAM-001'");
    const productoId = rows[0].id;
    const con = await repos.movimientos.insertar({ productoId, tipo: 'entrada', cantidad: 3, fecha: '2026-12-02', usuarioId: u.id });
    expect(con.usuario).toBe(`${PREFIJO}autor`);
    const sin = await repos.movimientos.insertar({ productoId, tipo: 'entrada', cantidad: 1, fecha: '2026-12-01' });
    expect(sin.usuario).toBeNull();
    await repos.movimientos.insertarVarios({ tipo: 'entrada', fecha: '2026-12-03', usuarioId: u.id, items: [{ productoId, cantidad: 2 }] });

    const historial = await repos.movimientos.historial(productoId);
    expect(historial.map((m) => [m.fecha, m.usuario])).toEqual([
      ['2026-12-03', `${PREFIJO}autor`],
      ['2026-12-02', `${PREFIJO}autor`],
      ['2026-12-01', null],
    ]);
    const { rows: guardados } = await query('SELECT usuario_id FROM movimientos ORDER BY fecha');
    expect(guardados.map((r) => r.usuario_id)).toEqual([null, u.id, u.id]);
    // Un usuario con movimientos no se puede borrar (ON DELETE RESTRICT).
    await expect(query('DELETE FROM usuarios WHERE id = $1', [u.id])).rejects.toMatchObject({ code: '23503' });
    await query('DELETE FROM movimientos');
  });
});
