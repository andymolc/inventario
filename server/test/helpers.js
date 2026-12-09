import request from 'supertest';
import { inject } from 'vitest';
import { createApp } from '../src/app.js';

export const app = createApp();

// Cuentas creadas por global-setup.js (contraseñas aleatorias de esta ejecución).
export const cuentas = inject('cuentasPrueba');

const METODOS = ['get', 'post', 'put', 'patch', 'delete'];

// Inicia sesión y devuelve la cookie "sesion=…".
export async function iniciarSesion(cuenta, aplicacion = app) {
  const res = await request(aplicacion).post('/api/sesion').send({ usuario: cuenta.nombre, contrasena: cuenta.contrasena });
  if (res.status !== 200) throw new Error(`No se pudo iniciar sesión como ${cuenta.nombre}: ${JSON.stringify(res.body)}`);
  return res.headers['set-cookie'].find((c) => c.startsWith('sesion=')).split(';')[0];
}

// Cliente supertest que agrega la cookie a cada petición.
export function conCookie(cookie, aplicacion = app) {
  return Object.fromEntries(METODOS.map((m) => [m, (url) => request(aplicacion)[m](url).set('Cookie', cookie)]));
}

// Una sesión por archivo de tests: argon2 es lento a propósito.
const cookies = {
  admin: await iniciarSesion(cuentas.admin),
  operador: await iniciarSesion(cuentas.operador),
};

// api(): cliente con sesión de admin (los tests existentes no cambian).
export const api = () => conCookie(cookies.admin);
export const apiComo = (rol) => conCookie(cookies[rol]);
export const apiSinSesion = () => request(app);

export const CATEGORIA = { telas: 1, camisas: 2, pantalones: 3, zapatos: 4, sombreros: 5 };

export async function crearProducto(datos = {}) {
  const res = await api()
    .post('/api/productos')
    .send({ sku: 'CAM-001', nombre: 'Camisa Oxford blanca', categoriaId: CATEGORIA.camisas, ...datos });
  if (res.status !== 201) throw new Error(`No se pudo crear el producto: ${JSON.stringify(res.body)}`);
  return res.body;
}

export async function registrarMovimiento(datos) {
  return api().post('/api/movimientos').send(datos);
}
