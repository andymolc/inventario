import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ErrorApi } from '../src/api.js';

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
