import { afterEach, describe, expect, it, vi } from 'vitest';
import { alNoAutenticado, api, ErrorApi } from '../src/api/index.js';

function respuesta(status, cuerpo) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (cuerpo === undefined) throw new Error('sin cuerpo');
      return cuerpo;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('cliente de API', () => {
  it('convierte un 409 en un ErrorApi con el mensaje del servidor', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        respuesta(409, {
          error: { codigo: 'STOCK_INSUFICIENTE', mensaje: 'Stock insuficiente: hay 6 disponibles', detalles: { disponible: 6 } },
        }),
      ),
    );
    const promesa = api.registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 7 });
    await expect(promesa).rejects.toBeInstanceOf(ErrorApi);
    await expect(promesa).rejects.toMatchObject({
      status: 409,
      codigo: 'STOCK_INSUFICIENTE',
      message: 'Stock insuficiente: hay 6 disponibles',
      detalles: { disponible: 6 },
    });
  });

  it('envía JSON en el POST y devuelve el cuerpo', async () => {
    const fetchFalso = vi.fn(async () => respuesta(201, { sku: 'CAM-001' }));
    vi.stubGlobal('fetch', fetchFalso);
    const res = await api.crearProducto({ sku: 'CAM-001' });
    expect(res).toEqual({ sku: 'CAM-001' });
    expect(fetchFalso).toHaveBeenCalledWith('/api/productos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku: 'CAM-001' }),
    });
  });

  it('envía el stock mínimo al editar, incluido null para quitarlo', async () => {
    const fetchFalso = vi.fn(async () => respuesta(200, {}));
    vi.stubGlobal('fetch', fetchFalso);
    await api.editarProducto('CAM-001', { nombre: 'Camisa', stockMinimo: null });
    expect(fetchFalso).toHaveBeenCalledWith('/api/productos/CAM-001', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre: 'Camisa', stockMinimo: null }),
    });
  });

  it('dashboardReabastecer pide /api/dashboard/reabastecer', async () => {
    const fetchFalso = vi.fn(async () => respuesta(200, { total: 0, productos: [] }));
    vi.stubGlobal('fetch', fetchFalso);
    expect(await api.dashboardReabastecer()).toEqual({ total: 0, productos: [] });
    expect(fetchFalso.mock.calls[0][0]).toBe('/api/dashboard/reabastecer');
  });

  it('codifica el SKU en la URL', async () => {
    const fetchFalso = vi.fn(async () => respuesta(200, {}));
    vi.stubGlobal('fetch', fetchFalso);
    await api.producto('CAM 1/A');
    expect(fetchFalso.mock.calls[0][0]).toBe('/api/productos/CAM%201%2FA');
  });

  it('devuelve null en un 204', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuesta(204)));
    expect(await api.eliminarProducto('CAM-001')).toBeNull();
  });

  it('informa cuando no hay conexión', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(api.categorias()).rejects.toMatchObject({ codigo: 'SIN_CONEXION' });
  });
});

describe('cliente de API: carga masiva', () => {
  it('envía el FormData tal cual, sin Content-Type manual', async () => {
    const fetchFalso = vi.fn(async () => respuesta(200, { filas: [], resumen: {} }));
    vi.stubGlobal('fetch', fetchFalso);
    const datos = new FormData();
    datos.append('tipo', 'entrada');
    await api.vistaPreviaCarga(datos);
    const [url, opciones] = fetchFalso.mock.calls[0];
    expect(url).toBe('/api/cargas/vista-previa');
    expect(opciones.method).toBe('POST');
    expect(opciones.body).toBe(datos);
    expect(opciones.headers).toBeUndefined();
  });

  it('un 409 de aplicación conserva la vista previa recalculada en detalles', async () => {
    const detalles = { filas: [{ fila: 2, sku: 'CAM-001', errores: [{ codigo: 'STOCK_INSUFICIENTE' }] }], resumen: { conErrores: 1 } };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => respuesta(409, { error: { codigo: 'CARGA_CON_ERRORES', mensaje: 'La carga tiene errores', detalles } })),
    );
    await expect(api.aplicarCarga({ tipo: 'salida', filas: [] })).rejects.toMatchObject({
      status: 409,
      codigo: 'CARGA_CON_ERRORES',
      detalles,
    });
  });
});

describe('sesión en la capa api', () => {
  it('iniciarSesion, sesionActual y cerrarSesion usan /api/sesion', async () => {
    const fetchFalso = vi.fn(async () => respuesta(200, { usuario: { nombre: 'ana' } }));
    vi.stubGlobal('fetch', fetchFalso);
    expect(await api.iniciarSesion('ana', 'clave-de-ana')).toEqual({ usuario: { nombre: 'ana' } });
    await api.sesionActual();
    expect(fetchFalso.mock.calls[0]).toEqual([
      '/api/sesion',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'ana', contrasena: 'clave-de-ana' }) },
    ]);
    expect(fetchFalso.mock.calls[1][0]).toBe('/api/sesion');
    expect(fetchFalso.mock.calls[1][1].method).toBe('GET');
    vi.stubGlobal('fetch', vi.fn(async () => respuesta(204)));
    expect(await api.cerrarSesion()).toBeNull();
    expect(fetch.mock.calls[0][1].method).toBe('DELETE');
  });

  it('un 401 de una ruta común avisa al suscriptor; el del login no', async () => {
    const aviso = vi.fn();
    const quitar = alNoAutenticado(aviso);
    vi.stubGlobal('fetch', vi.fn(async () => respuesta(401, { error: { codigo: 'NO_AUTENTICADO', mensaje: 'Inicia sesión para continuar' } })));
    await expect(api.productos()).rejects.toMatchObject({ status: 401, codigo: 'NO_AUTENTICADO' });
    expect(aviso).toHaveBeenCalledTimes(1);

    await expect(api.iniciarSesion('ana', 'mala')).rejects.toMatchObject({ status: 401 });
    await expect(api.sesionActual()).rejects.toMatchObject({ status: 401 });
    expect(aviso).toHaveBeenCalledTimes(1);

    quitar();
    await expect(api.productos()).rejects.toMatchObject({ status: 401 });
    expect(aviso).toHaveBeenCalledTimes(1);
  });

  it('un 403 no avisa de sesión vencida', async () => {
    const aviso = vi.fn();
    const quitar = alNoAutenticado(aviso);
    vi.stubGlobal('fetch', vi.fn(async () => respuesta(403, { error: { codigo: 'SIN_PERMISO', mensaje: 'No tienes permiso para esta acción' } })));
    await expect(api.eliminarProducto('CAM-001')).rejects.toMatchObject({ status: 403 });
    expect(aviso).not.toHaveBeenCalled();
    quitar();
  });
});
