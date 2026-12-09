// Casos de uso de autenticación con dobles en memoria y reloj falso.
import { beforeEach, describe, expect, it } from 'vitest';
import { crearCasosAutenticacion, DURACION_SESION_MS } from '../../src/application/autenticacion.js';
import { NoAutenticado, SinPermiso } from '../../src/domain/errores.js';
import { PERMISOS } from '../../src/domain/permisos.js';

function crearEntorno() {
  const filas = [];
  const sesionesGuardadas = new Map();
  const llamadas = { verificar: [] };
  let instante = new Date('2026-12-09T08:00:00Z');
  let contador = 0;

  const usuarios = {
    buscarPorNombre: async (n) => filas.find((u) => u.nombre.toLowerCase() === n.toLowerCase()) ?? null,
    crear: async ({ nombre, hash, rol }) => {
      const u = { id: filas.length + 1, nombre, hash, rol };
      filas.push(u);
      return { id: u.id, nombre, rol };
    },
    contar: async () => filas.length,
  };
  const sesiones = {
    crear: async (s) => sesionesGuardadas.set(s.tokenHash, s),
    buscarVigente: async (h, ahora) => {
      const s = sesionesGuardadas.get(h);
      if (!s || s.expiraEn <= ahora) return null;
      const u = filas.find((f) => f.id === s.usuarioId);
      return { id: u.id, nombre: u.nombre, rol: u.rol, expiraEn: s.expiraEn };
    },
    borrar: async (h) => sesionesGuardadas.delete(h),
    borrarVencidas: async (ahora) => {
      for (const [h, s] of sesionesGuardadas) if (s.expiraEn <= ahora) sesionesGuardadas.delete(h);
    },
  };
  // Hasher falso y rápido: "hash:<texto>".
  const hasher = {
    hash: async (t) => `hash:${t}`,
    verificar: async (hash, t) => {
      llamadas.verificar.push(hash);
      return hash === `hash:${t}`;
    },
  };
  const tokens = { nuevo: () => `token-${++contador}`, huella: (t) => `huella(${t})` };
  const reloj = { ahora: () => instante, hoy: () => '2026-12-09' };
  const avanzar = (ms) => {
    instante = new Date(instante.getTime() + ms);
  };

  const casos = crearCasosAutenticacion({ usuarios, sesiones, hasher, tokens, reloj });
  return { casos, filas, sesionesGuardadas, llamadas, avanzar };
}

let e;
beforeEach(async () => {
  e = crearEntorno();
  await e.casos.crearUsuario({ nombre: 'ana', contrasena: 'clave-de-ana', rol: 'admin' });
  await e.casos.crearUsuario({ nombre: 'luis', contrasena: 'clave-de-luis', rol: 'operador' });
  e.llamadas.verificar.length = 0;
});

const MINUTO = 60 * 1000;

describe('iniciarSesion', () => {
  it('con credenciales correctas devuelve token, vencimiento y usuario con permisos', async () => {
    const r = await e.casos.iniciarSesion({ nombre: ' LUIS ', contrasena: 'clave-de-luis' });
    expect(r.token).toBe('token-1');
    expect(r.expiraEn.toISOString()).toBe('2026-12-09T16:00:00.000Z');
    expect(r.usuario).toEqual({
      nombre: 'luis',
      rol: 'operador',
      permisos: [PERMISOS.CATALOGO_VER, PERMISOS.MOVIMIENTOS_REGISTRAR, PERMISOS.DASHBOARD_VER],
    });
    // Guarda la huella, no el token.
    expect([...e.sesionesGuardadas.keys()]).toEqual(['huella(token-1)']);
  });

  it('la sesión dura 8 horas', () => {
    expect(DURACION_SESION_MS).toBe(8 * 60 * MINUTO);
  });

  it.each([
    ['contraseña incorrecta', { nombre: 'ana', contrasena: 'otra-clave' }],
    ['usuario inexistente', { nombre: 'nadie', contrasena: 'clave-de-ana' }],
    ['sin contraseña', { nombre: 'ana' }],
    ['contraseña no texto', { nombre: 'ana', contrasena: 12345678901 }],
  ])('%s: mismo error y una sola verificación', async (_caso, datos) => {
    const error = await e.casos.iniciarSesion(datos).catch((x) => x);
    expect(error).toBeInstanceOf(NoAutenticado);
    expect(error).toMatchObject({ codigo: 'CREDENCIALES_INVALIDAS', message: 'Usuario o contraseña incorrectos' });
    expect(e.llamadas.verificar).toHaveLength(1);
    expect(e.sesionesGuardadas.size).toBe(0);
  });

  it('con un usuario inexistente verifica contra el señuelo, no contra otra cuenta', async () => {
    await e.casos.iniciarSesion({ nombre: 'nadie', contrasena: 'x' }).catch(() => {});
    const [hash] = e.llamadas.verificar;
    expect(e.filas.map((u) => u.hash)).not.toContain(hash);
  });

  it('borra las sesiones vencidas al iniciar sesión', async () => {
    await e.casos.iniciarSesion({ nombre: 'ana', contrasena: 'clave-de-ana' });
    e.avanzar(DURACION_SESION_MS);
    await e.casos.iniciarSesion({ nombre: 'luis', contrasena: 'clave-de-luis' });
    expect([...e.sesionesGuardadas.keys()]).toEqual(['huella(token-2)']);
  });
});

describe('sesionActual y vencimiento', () => {
  it('devuelve el usuario de una sesión vigente', async () => {
    const { token } = await e.casos.iniciarSesion({ nombre: 'ana', contrasena: 'clave-de-ana' });
    expect(await e.casos.sesionActual(token)).toMatchObject({ id: 1, nombre: 'ana', rol: 'admin' });
  });

  it('vigente a las 7:59 e inválida a las 8:01', async () => {
    const { token } = await e.casos.iniciarSesion({ nombre: 'ana', contrasena: 'clave-de-ana' });
    e.avanzar(7 * 60 * MINUTO + 59 * MINUTO);
    await expect(e.casos.sesionActual(token)).resolves.toMatchObject({ nombre: 'ana' });
    e.avanzar(2 * MINUTO);
    await expect(e.casos.sesionActual(token)).rejects.toMatchObject({ codigo: 'NO_AUTENTICADO' });
  });

  it('vence exactamente a las 8 horas', async () => {
    const { token } = await e.casos.iniciarSesion({ nombre: 'ana', contrasena: 'clave-de-ana' });
    e.avanzar(DURACION_SESION_MS);
    await expect(e.casos.sesionActual(token)).rejects.toBeInstanceOf(NoAutenticado);
  });

  it('sin token o con un token desconocido lanza NoAutenticado', async () => {
    await expect(e.casos.sesionActual(undefined)).rejects.toMatchObject({ codigo: 'NO_AUTENTICADO' });
    await expect(e.casos.sesionActual('inventado')).rejects.toMatchObject({ codigo: 'NO_AUTENTICADO' });
  });
});

describe('cerrarSesion', () => {
  it('invalida el token', async () => {
    const { token } = await e.casos.iniciarSesion({ nombre: 'ana', contrasena: 'clave-de-ana' });
    await e.casos.cerrarSesion(token);
    await expect(e.casos.sesionActual(token)).rejects.toBeInstanceOf(NoAutenticado);
  });

  it('sin token no hace nada', async () => {
    await expect(e.casos.cerrarSesion(undefined)).resolves.toBeUndefined();
  });
});

describe('crearUsuario', () => {
  it('guarda el hash, nunca la contraseña', async () => {
    const creado = await e.casos.crearUsuario({ nombre: ' pedro ', contrasena: 'clave-de-pedro', rol: 'operador' });
    expect(creado).toEqual({ id: 3, nombre: 'pedro', rol: 'operador' });
    expect(e.filas[2].hash).toBe('hash:clave-de-pedro');
  });

  it('rechaza un usuario existente sin distinguir mayúsculas', async () => {
    await expect(e.casos.crearUsuario({ nombre: 'ANA', contrasena: 'otra-clave-x', rol: 'admin' })).rejects.toMatchObject({
      codigo: 'USUARIO_EXISTENTE',
      message: 'Ya existe el usuario ANA',
    });
    expect(e.filas).toHaveLength(2);
  });

  it.each([
    [{ nombre: 'pedro', contrasena: 'corta', rol: 'operador' }, 'al menos 10'],
    [{ nombre: 'pedro12345', contrasena: 'PEDRO12345', rol: 'operador' }, 'igual al usuario'],
    [{ nombre: 'pedro', contrasena: 'clave-de-pedro', rol: 'jefe' }, 'El rol debe ser'],
    [{ nombre: 'p', contrasena: 'clave-de-pedro', rol: 'operador' }, 'El usuario debe tener'],
  ])('rechaza datos inválidos: %j', async (datos, mensaje) => {
    await expect(e.casos.crearUsuario(datos)).rejects.toThrow(mensaje);
    expect(e.filas).toHaveLength(2);
  });

  it('hayUsuarios', async () => {
    expect(await e.casos.hayUsuarios()).toBe(true);
    expect(await crearEntorno().casos.hayUsuarios()).toBe(false);
  });
});

describe('autorizar', () => {
  it('permite lo que el rol puede y lanza SinPermiso si no', () => {
    expect(() => e.casos.autorizar({ rol: 'operador' }, PERMISOS.MOVIMIENTOS_REGISTRAR)).not.toThrow();
    expect(() => e.casos.autorizar({ rol: 'operador' }, PERMISOS.CARGAS_USAR)).toThrow(SinPermiso);
    expect(() => e.casos.autorizar({ rol: 'admin' }, PERMISOS.CARGAS_USAR)).not.toThrow();
    expect(() => e.casos.autorizar(undefined, PERMISOS.CATALOGO_VER)).toThrow(SinPermiso);
  });
});
