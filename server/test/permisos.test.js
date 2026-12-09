// Control de acceso: 401 sin sesión, 403 sin permiso, y el autor de los movimientos.
import { describe, expect, it } from 'vitest';
import { query } from '../src/infrastructure/db/pool.js';
import { api, apiComo, apiSinSesion, crearProducto, cuentas } from './helpers.js';

// [método, ruta, cuerpo] de cada ruta de la API, con datos válidos.
const RUTAS = {
  catalogo: [
    ['get', '/api/salud'],
    ['get', '/api/categorias'],
    ['get', '/api/productos'],
    ['get', '/api/productos/CAM-001'],
    ['get', '/api/productos/CAM-001/movimientos'],
  ],
  dashboard: [
    ['get', '/api/dashboard/categorias'],
    ['get', '/api/dashboard/rotacion'],
    ['get', '/api/dashboard/estancados'],
  ],
  movimientos: [['post', '/api/movimientos', { sku: 'CAM-001', tipo: 'entrada', cantidad: 1 }]],
  edicionProductos: [
    ['post', '/api/productos', { sku: 'NUEVO-1', nombre: 'Nuevo', categoriaId: 2 }],
    ['patch', '/api/productos/CAM-001', { nombre: 'Otro nombre' }],
    ['delete', '/api/productos/CAM-001'],
  ],
  cargas: [
    ['get', '/api/cargas/plantilla'],
    ['post', '/api/cargas/vista-previa'],
    ['post', '/api/cargas/aplicar', { tipo: 'entrada', filas: [{ fila: 2, sku: 'CAM-001', cantidad: 1 }] }],
  ],
};
const TODAS = Object.values(RUTAS).flat();
const SOLO_ADMIN = [...RUTAS.edicionProductos, ...RUTAS.cargas];
const DEL_OPERADOR = [...RUTAS.catalogo, ...RUTAS.dashboard, ...RUTAS.movimientos];

const pedir = (cliente, [metodo, ruta, cuerpo]) => {
  const req = cliente[metodo](ruta);
  return cuerpo === undefined ? req : req.send(cuerpo);
};

describe('sin sesión: 401 en toda la API', () => {
  it.each([...TODAS, ['get', '/api/no-existe'], ['post', '/api/no-existe', {}], ['get', '/api/sesion'], ['delete', '/api/sesion']])(
    '%s %s',
    async (...ruta) => {
      const res = await pedir(apiSinSesion(), ruta);
      expect(res.status).toBe(401);
      expect(res.body.error.codigo).toBe('NO_AUTENTICADO');
    },
  );

  it('una cookie con un token inventado tampoco sirve', async () => {
    const res = await apiSinSesion().get('/api/productos').set('Cookie', 'sesion=abc');
    expect(res.status).toBe(401);
  });
});

describe('operador: 403 en lo que solo puede el admin', () => {
  it.each(SOLO_ADMIN)('%s %s', async (...ruta) => {
    await crearProducto();
    const res = await pedir(apiComo('operador'), ruta);
    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({ codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción' });
  });

  it('el permiso se comprueba antes de validar el cuerpo', async () => {
    const invalidos = [
      apiComo('operador').post('/api/productos').send({}),
      apiComo('operador').post('/api/productos').set('Content-Type', 'application/json').send('{no es json'),
      apiComo('operador').post('/api/cargas/vista-previa'), // sin archivo
      apiComo('operador').post('/api/cargas/aplicar').send({ filas: 'x' }),
      apiComo('operador').delete('/api/productos/NO-EXISTE'),
    ];
    for (const res of await Promise.all(invalidos)) {
      expect(res.status).toBe(403);
    }
  });

  it('no cambia nada: el producto sigue existiendo', async () => {
    await crearProducto();
    await apiComo('operador').delete('/api/productos/CAM-001');
    expect((await api().get('/api/productos/CAM-001')).status).toBe(200);
  });
});

describe('operador: puede consultar, registrar movimientos y ver el dashboard', () => {
  it.each(DEL_OPERADOR)('%s %s responde igual que al admin', async (...ruta) => {
    await crearProducto();
    const comoOperador = await pedir(apiComo('operador'), ruta);
    expect(comoOperador.status).toBeLessThan(300);
    if (ruta[0] === 'get') {
      const comoAdmin = await pedir(api(), ruta);
      expect(comoOperador.status).toBe(comoAdmin.status);
      expect(comoOperador.body).toEqual(comoAdmin.body);
    }
  });
});

describe('admin: puede todo', () => {
  it.each(TODAS)('%s %s', async (...ruta) => {
    await crearProducto();
    const res = await pedir(api(), ruta);
    // vista-previa sin archivo responde 400 por validación: pasó el control de acceso.
    expect([401, 403]).not.toContain(res.status);
  });
});

describe('autor de los movimientos', () => {
  const autorDe = async (id) =>
    (await query('SELECT u.nombre FROM movimientos m JOIN usuarios u ON u.id = m.usuario_id WHERE m.id = $1', [id])).rows[0]?.nombre;

  it('el movimiento del operador queda con su autor aunque el cuerpo diga otro', async () => {
    await crearProducto();
    const res = await apiComo('operador')
      .post('/api/movimientos')
      .send({ sku: 'CAM-001', tipo: 'entrada', cantidad: 5, usuario: cuentas.admin.nombre, usuarioId: 1 });
    expect(res.status).toBe(201);
    expect(res.body.movimiento.usuario).toBe('operador-test');
    expect(await autorDe(res.body.movimiento.id)).toBe('operador-test');
  });

  it('el historial muestra el autor', async () => {
    await crearProducto();
    await apiComo('operador').post('/api/movimientos').send({ sku: 'CAM-001', tipo: 'entrada', cantidad: 2 });
    const historial = await apiComo('operador').get('/api/productos/CAM-001/movimientos');
    expect(historial.body.map((m) => m.usuario)).toEqual(['operador-test']);
  });

  it('una carga aplicada por el admin queda con su autor en todas las filas', async () => {
    await crearProducto();
    await crearProducto({ sku: 'ZAP-001', nombre: 'Zapato', categoriaId: 4 });
    const res = await api()
      .post('/api/cargas/aplicar')
      .send({
        tipo: 'entrada',
        filas: [
          { fila: 2, sku: 'CAM-001', cantidad: 3 },
          { fila: 3, sku: 'ZAP-001', cantidad: 4 },
          { fila: 4, sku: 'CAM-001', cantidad: 1 },
        ],
      });
    expect(res.status).toBe(201);
    const { rows } = await query('SELECT u.nombre FROM movimientos m LEFT JOIN usuarios u ON u.id = m.usuario_id');
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.nombre === 'admin-test')).toBe(true);
  });
});
