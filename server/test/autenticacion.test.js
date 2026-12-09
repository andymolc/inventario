// Login, sesión, logout, cookie, vencimiento y límite de intentos (HTTP).
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { query } from '../src/infrastructure/db/pool.js';
import { app, conCookie, cuentas, iniciarSesion } from './helpers.js';

const login = (datos, aplicacion = app) => request(aplicacion).post('/api/sesion').send(datos);
const cookieDe = (res) => res.headers['set-cookie']?.find((c) => c.startsWith('sesion='));
const valor = (setCookie) => setCookie.split(';')[0];
const operador = cuentas.operador;

describe('POST /api/sesion (login)', () => {
  it('con credenciales correctas responde el usuario y fija la cookie', async () => {
    const res = await login({ usuario: operador.nombre, contrasena: operador.contrasena });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      usuario: { nombre: 'operador-test', rol: 'operador', permisos: ['catalogo.ver', 'movimientos.registrar', 'dashboard.ver'] },
    });
    const cookie = cookieDe(res);
    expect(cookie).toMatch(/^sesion=[A-Za-z0-9_-]{43};/);
    expect(cookie).toMatch(/; HttpOnly/);
    expect(cookie).toMatch(/; SameSite=Strict/);
    expect(cookie).toMatch(/; Max-Age=28800;/);
    expect(cookie).toMatch(/; Path=\//);
    // En desarrollo y tests (COOKIE_SEGURA sin definir) no lleva Secure.
    expect(cookie).not.toMatch(/Secure/);
  });

  it('con cookieSegura lleva Secure', async () => {
    const segura = createApp({ opciones: { cookieSegura: true } });
    const res = await login({ usuario: operador.nombre, contrasena: operador.contrasena }, segura);
    expect(cookieDe(res)).toMatch(/; Secure/);
  });

  it('el nombre no distingue mayúsculas ni espacios', async () => {
    const res = await login({ usuario: ' OPERADOR-TEST ', contrasena: operador.contrasena });
    expect(res.status).toBe(200);
    expect(res.body.usuario.nombre).toBe('operador-test');
  });

  it('contraseña incorrecta y usuario inexistente dan la misma respuesta 401', async () => {
    const incorrecta = await login({ usuario: operador.nombre, contrasena: 'no-es-la-clave' });
    const inexistente = await login({ usuario: 'nadie-existe', contrasena: 'no-es-la-clave' });
    for (const res of [incorrecta, inexistente]) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: { codigo: 'CREDENCIALES_INVALIDAS', mensaje: 'Usuario o contraseña incorrectos' } });
      expect(cookieDe(res)).toBeUndefined();
    }
  });

  it('sin usuario o contraseña responde 400', async () => {
    const res = await login({ usuario: operador.nombre });
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ codigo: 'VALIDACION', mensaje: 'Indica usuario y contraseña' });
  });

  it('guarda solo la huella del token', async () => {
    const res = await login({ usuario: operador.nombre, contrasena: operador.contrasena });
    const token = valor(cookieDe(res)).slice('sesion='.length);
    const { rows } = await query('SELECT count(*)::int AS n FROM sesiones WHERE token_hash = $1', [token]);
    expect(rows[0].n).toBe(0);
  });
});

describe('GET /api/sesion', () => {
  it('con cookie devuelve el usuario conectado', async () => {
    const cookie = await iniciarSesion(operador);
    const res = await conCookie(cookie).get('/api/sesion');
    expect(res.status).toBe(200);
    expect(res.body.usuario).toMatchObject({ nombre: 'operador-test', rol: 'operador' });
    expect(res.body.usuario).not.toHaveProperty('id');
  });

  it('sin cookie o con una cookie inventada responde 401', async () => {
    for (const res of [await request(app).get('/api/sesion'), await conCookie('sesion=inventada').get('/api/sesion')]) {
      expect(res.status).toBe(401);
      expect(res.body.error).toEqual({ codigo: 'NO_AUTENTICADO', mensaje: 'Inicia sesión para continuar' });
    }
  });
});

describe('DELETE /api/sesion (logout)', () => {
  it('invalida la sesión en el servidor y borra la cookie', async () => {
    const cookie = await iniciarSesion(operador);
    const res = await conCookie(cookie).delete('/api/sesion');
    expect(res.status).toBe(204);
    expect(cookieDe(res)).toMatch(/^sesion=;.*Expires=Thu, 01 Jan 1970/);
    // Reutilizar la cookie anterior ya no sirve.
    const despues = await conCookie(cookie).get('/api/productos');
    expect(despues.status).toBe(401);
  });

  it('sin sesión responde 401', async () => {
    expect((await request(app).delete('/api/sesion')).status).toBe(401);
  });
});

describe('vencimiento a las 8 horas', () => {
  it('vigente a las 7:59 y 401 a las 8:01', async () => {
    let ahora = new Date();
    const reloj = { hoy: () => '2026-12-09', ahora: () => ahora };
    const conReloj = createApp({ reloj });
    const cookie = await iniciarSesion(operador, conReloj);

    ahora = new Date(ahora.getTime() + (7 * 60 + 59) * 60 * 1000);
    expect((await conCookie(cookie, conReloj).get('/api/sesion')).status).toBe(200);

    ahora = new Date(ahora.getTime() + 2 * 60 * 1000);
    const vencida = await conCookie(cookie, conReloj).get('/api/sesion');
    expect(vencida.status).toBe(401);
    expect(vencida.body.error.codigo).toBe('NO_AUTENTICADO');
  });
});

describe('límite de intentos de login', () => {
  it('el sexto intento fallido responde 429 con Retry-After, aunque la contraseña sea correcta', async () => {
    const limitada = createApp();
    for (let i = 0; i < 5; i++) {
      expect((await login({ usuario: operador.nombre, contrasena: 'mala-clave-123' }, limitada)).status).toBe(401);
    }
    const sexto = await login({ usuario: operador.nombre, contrasena: operador.contrasena }, limitada);
    expect(sexto.status).toBe(429);
    expect(sexto.body.error.codigo).toBe('DEMASIADOS_INTENTOS');
    expect(Number(sexto.headers['retry-after'])).toBeGreaterThan(0);
    expect(cookieDe(sexto)).toBeUndefined();
  });

  it('el bloqueo de un usuario no afecta a otro desde la misma IP', async () => {
    const limitada = createApp();
    for (let i = 0; i < 6; i++) await login({ usuario: operador.nombre, contrasena: 'mala-clave-123' }, limitada);
    const otro = await login({ usuario: cuentas.admin.nombre, contrasena: cuentas.admin.contrasena }, limitada);
    expect(otro.status).toBe(200);
  });

  it('el nombre en mayúsculas cuenta para el mismo usuario', async () => {
    const limitada = createApp();
    for (let i = 0; i < 5; i++) {
      await login({ usuario: i % 2 ? 'OPERADOR-TEST' : 'operador-test', contrasena: 'mala-clave-123' }, limitada);
    }
    expect((await login({ usuario: 'Operador-Test', contrasena: 'mala' }, limitada)).status).toBe(429);
  });

  it('los inicios de sesión correctos no cuentan como fallos', async () => {
    const limitada = createApp();
    for (let i = 0; i < 4; i++) await login({ usuario: operador.nombre, contrasena: 'mala-clave-123' }, limitada);
    for (let i = 0; i < 3; i++) {
      expect((await login({ usuario: operador.nombre, contrasena: operador.contrasena }, limitada)).status).toBe(200);
    }
    // 4 fallos + 3 éxitos: el quinto fallo todavía se atiende (401, no 429).
    expect((await login({ usuario: operador.nombre, contrasena: 'mala-clave-123' }, limitada)).status).toBe(401);
    expect((await login({ usuario: operador.nombre, contrasena: 'mala-clave-123' }, limitada)).status).toBe(429);
  });

  it('se puede configurar la ventana y el máximo', async () => {
    const limitada = createApp({ opciones: { limiteLogin: { maximo: 1, ventanaMs: 60_000 } } });
    await login({ usuario: operador.nombre, contrasena: 'mala-clave-123' }, limitada);
    expect((await login({ usuario: operador.nombre, contrasena: 'mala-clave-123' }, limitada)).status).toBe(429);
  });
});
