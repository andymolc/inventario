// Cabeceras de seguridad, límites de tamaño y errores sin detalles internos.
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { api, apiSinSesion, conCookie, crearProducto, cuentas, iniciarSesion } from './helpers.js';

describe('cabeceras de seguridad (helmet)', () => {
  it.each([
    ['con sesión', () => api().get('/api/productos')],
    ['rechazada con 401', () => apiSinSesion().get('/api/productos')],
    ['login fallido', () => apiSinSesion().post('/api/sesion').send({ usuario: 'x', contrasena: 'y' })],
    ['ruta fuera de /api', () => apiSinSesion().get('/')],
  ])('%s', async (_caso, peticion) => {
    const res = await peticion();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(res.headers['content-security-policy']).toMatch(/default-src 'self'/);
    expect(res.headers['content-security-policy']).toMatch(/frame-ancestors 'self'/);
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('límites de tamaño', () => {
  it('un JSON de 200 KB a POST /api/productos responde 413', async () => {
    const res = await api()
      .post('/api/productos')
      .send({ sku: 'CAM-001', nombre: 'x'.repeat(200 * 1024), categoriaId: 2 });
    expect(res.status).toBe(413);
    expect(res.body.error).toEqual({ codigo: 'DEMASIADO_GRANDE', mensaje: 'El cuerpo de la petición es demasiado grande' });
  });

  it('el login también limita el cuerpo a 100 KB', async () => {
    const res = await apiSinSesion().post('/api/sesion').send({ usuario: 'x', contrasena: 'y'.repeat(200 * 1024) });
    expect(res.status).toBe(413);
  });

  it('POST /api/cargas/aplicar acepta 5000 filas (más de 100 KB)', async () => {
    await crearProducto();
    const filas = Array.from({ length: 5000 }, (_, i) => ({ fila: i + 2, sku: 'CAM-001', cantidad: 1 }));
    const cuerpo = { tipo: 'entrada', filas };
    expect(JSON.stringify(cuerpo).length).toBeGreaterThan(100 * 1024);
    const res = await api().post('/api/cargas/aplicar').send(cuerpo);
    expect(res.status).toBe(201);
    expect(res.body.registrados).toBe(1);
    expect(res.body.movimientos[0].cantidad).toBe(5000);
  });

  it('un archivo de más de 2 MB responde 400 ARCHIVO_DEMASIADO_GRANDE', async () => {
    const grande = Buffer.alloc(2 * 1024 * 1024 + 1, 'a');
    const res = await api().post('/api/cargas/vista-previa').field('tipo', 'entrada').attach('archivo', grande, 'carga.csv');
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('ARCHIVO_DEMASIADO_GRANDE');
  });

  it('un campo de formulario de más de 1 KB responde 400 ARCHIVO_INVALIDO', async () => {
    const res = await api()
      .post('/api/cargas/vista-previa')
      .field('tipo', 'e'.repeat(1025))
      .attach('archivo', Buffer.from('sku,cantidad\nCAM-001,1\n'), 'carga.csv');
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({ codigo: 'ARCHIVO_INVALIDO', mensaje: 'El formulario de la carga no es válido' });
  });

  it('demasiados campos de formulario responde 400 ARCHIVO_INVALIDO', async () => {
    let req = api().post('/api/cargas/vista-previa');
    for (let i = 0; i < 6; i++) req = req.field(`campo${i}`, 'x');
    const res = await req.attach('archivo', Buffer.from('sku,cantidad\n'), 'carga.csv');
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('ARCHIVO_INVALIDO');
  });
});

describe('errores sin detalles internos', () => {
  it('un error de la base sin traducir responde 500 genérico, sin el mensaje original', async () => {
    const original = 'relation "categorias_secreta" does not exist';
    const falla = createApp({
      categorias: {
        listar: async () => {
          throw Object.assign(new Error(original), { code: '42P01', table: 'categorias_secreta' });
        },
      },
    });
    const cookie = await iniciarSesion(cuentas.admin, falla);
    const consola = console.error;
    console.error = () => {};
    try {
      const res = await conCookie(cookie, falla).get('/api/categorias');
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: { codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' } });
      expect(res.text).not.toMatch(/categorias_secreta|relation|42P01|at /);
    } finally {
      console.error = consola;
    }
  });

  it('una restricción de la base se traduce sin el nombre de la restricción', async () => {
    await crearProducto();
    await api().post('/api/movimientos').send({ sku: 'CAM-001', tipo: 'entrada', cantidad: 1 });
    const res = await api().delete('/api/productos/CAM-001');
    expect(res.status).toBe(409);
    expect(res.text).not.toMatch(/movimientos_producto_id_fkey|constraint|violates/);
  });

  it('un charset no soportado responde 415 sin detalles', async () => {
    const res = await api()
      .post('/api/productos')
      .set('Content-Type', 'application/json; charset=klingon')
      .send('{"sku":"X"}');
    expect(res.status).toBe(415);
    expect(res.body.error).toEqual({ codigo: 'PETICION_INVALIDA', mensaje: 'La petición no es válida' });
    expect(res.text).not.toMatch(/klingon|unsupported/i);
  });
});
