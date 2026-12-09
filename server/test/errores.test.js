import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { conflicto } from '../src/domain/errores.js';
import { ErrorApi, manejadorErrores } from '../src/interfaces/http/errores.js';

function respuestaFalsa() {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
}

function manejar(err) {
  const res = respuestaFalsa();
  manejadorErrores(err, {}, res, () => {});
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
}

describe('manejadorErrores', () => {
  it('usa el estado y el código de un ErrorApi', () => {
    const r = manejar(conflicto('STOCK_INSUFICIENTE', 'Stock insuficiente', { disponible: 2 }));
    expect(r.status).toBe(409);
    expect(r.body).toEqual({
      error: { codigo: 'STOCK_INSUFICIENTE', mensaje: 'Stock insuficiente', detalles: { disponible: 2 } },
    });
  });

  it('omite detalles cuando no hay', () => {
    const r = manejar(new ErrorApi(404, 'NO_ENCONTRADO', 'No existe'));
    expect(r.body).toEqual({ error: { codigo: 'NO_ENCONTRADO', mensaje: 'No existe' } });
  });

  it('convierte un error de zod en 400 con el campo afectado', () => {
    const { error } = z.object({ nombre: z.string({ error: 'El nombre es obligatorio' }) }).safeParse({});
    const r = manejar(error);
    expect(r.status).toBe(400);
    expect(r.body.error.codigo).toBe('VALIDACION');
    expect(r.body.error.detalles).toEqual([{ campo: 'nombre', mensaje: 'El nombre es obligatorio' }]);
  });

  it('traduce el error 23505 de SKU único a 409', () => {
    const r = manejar({ code: '23505', constraint: 'productos_sku_unico' });
    expect(r.status).toBe(409);
    expect(r.body.error.codigo).toBe('SKU_DUPLICADO');
  });

  it('traduce el error 23514 de stock negativo a 409', () => {
    const r = manejar({ code: '23514', constraint: 'productos_stock_no_negativo' });
    expect(r.status).toBe(409);
    expect(r.body.error.codigo).toBe('STOCK_INSUFICIENTE');
  });

  it('responde 500 sin exponer el error ante algo inesperado', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = manejar(new Error('detalle interno'));
    expect(r.status).toBe(500);
    expect(r.body.error.mensaje).not.toContain('detalle interno');
    spy.mockRestore();
  });
});
