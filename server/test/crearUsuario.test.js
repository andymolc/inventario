// CLI de cuentas (npm run crear-admin / crear-usuario) de punta a punta contra
// inventario_test, con la entrada por tubería.
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { query } from '../src/infrastructure/db/pool.js';

const SERVER = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PREFIJO = 'cli-test-';

function ejecutar(lineas, args = []) {
  return new Promise((resolver, rechazar) => {
    const hijo = spawn(process.execPath, ['src/crearUsuario.js', ...args], {
      cwd: SERVER,
      env: { ...process.env, NODE_ENV: 'test' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let salida = '';
    hijo.stdout.on('data', (d) => (salida += d));
    hijo.stderr.on('data', (d) => (salida += d));
    hijo.on('error', rechazar);
    hijo.on('close', (codigo) => resolver({ codigo, salida }));
    hijo.stdin.end(lineas.map((l) => `${l}\n`).join(''));
  });
}

const cuenta = async (nombre) => (await query('SELECT nombre, rol, hash FROM usuarios WHERE nombre = $1', [nombre])).rows[0];

afterEach(async () => {
  await query(`DELETE FROM usuarios WHERE nombre LIKE '${PREFIJO}%'`);
});

describe('npm run crear-admin', () => {
  it('crea un admin con la contraseña hasheada y no la muestra', async () => {
    const clave = 'clave-del-admin-1';
    const { codigo, salida } = await ejecutar([`${PREFIJO}admin`, clave, clave], ['--rol', 'admin']);
    expect(codigo).toBe(0);
    expect(salida).toContain(`Listo: usuario "${PREFIJO}admin" creado con rol admin.`);
    expect(salida).toContain('inventario_test');
    const guardada = await cuenta(`${PREFIJO}admin`);
    expect(guardada.rol).toBe('admin');
    expect(guardada.hash).toMatch(/^\$argon2id\$/);
    expect(salida).not.toContain(clave);
    expect(salida).not.toContain(guardada.hash);
  });
});

describe('npm run crear-usuario', () => {
  it('pide el rol y crea un operador', async () => {
    const clave = 'clave-del-operador';
    const { codigo, salida } = await ejecutar([`${PREFIJO}luis`, 'Operador', clave, clave]);
    expect(codigo).toBe(0);
    expect(salida).toContain('Rol (admin u operador): ');
    expect((await cuenta(`${PREFIJO}luis`)).rol).toBe('operador');
    expect(salida).not.toContain(clave);
  });

  it.each([
    ['contraseña corta', [`${PREFIJO}a`, 'operador', 'corta', 'corta'], 'La contraseña debe tener al menos 10 caracteres'],
    ['igual al usuario', [`${PREFIJO}igual1`, 'operador', `${PREFIJO}IGUAL1`, `${PREFIJO}IGUAL1`], 'La contraseña no puede ser igual al usuario'],
    ['sin confirmar', [`${PREFIJO}b`, 'operador', 'clave-larga-1', 'clave-larga-2'], 'Las contraseñas no coinciden'],
    ['rol inválido', [`${PREFIJO}c`, 'jefe', 'clave-larga-1', 'clave-larga-1'], 'El rol debe ser admin u operador'],
    ['entrada incompleta', [`${PREFIJO}d`, 'operador'], 'Entrada cancelada'],
  ])('%s: explica el motivo, sale con 1 y no crea la cuenta', async (_caso, lineas, mensaje) => {
    const { codigo, salida } = await ejecutar(lineas);
    expect(codigo).toBe(1);
    expect(salida).toContain(mensaje);
    expect(salida).not.toMatch(/clave-larga|\$argon2/);
    expect(await cuenta(lineas[0])).toBeUndefined();
  });

  it('un usuario existente no se modifica', async () => {
    const clave = 'clave-original-1';
    await ejecutar([`${PREFIJO}ana`, 'operador', clave, clave]);
    const antes = await cuenta(`${PREFIJO}ana`);
    const { codigo, salida } = await ejecutar([`${PREFIJO}ANA`, 'admin', 'otra-clave-12', 'otra-clave-12']);
    expect(codigo).toBe(1);
    expect(salida).toContain(`Ya existe el usuario ${PREFIJO}ANA`);
    expect(await cuenta(`${PREFIJO}ana`)).toEqual(antes);
  });
});
