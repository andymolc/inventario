import { describe, expect, it } from 'vitest';
import { crearCasosMovimientos } from '../../src/application/movimientos.js';
import { crearDobles } from './dobles.js';

function preparar(stock = 5) {
  const d = crearDobles({ productos: [{ sku: 'CAM-001', stock }] });
  return { ...d, casos: crearCasosMovimientos({ uow: d.uow, reloj: d.reloj }) };
}

describe('registrarMovimiento', () => {
  it('usa la fecha del reloj si no se indica', async () => {
    const { casos } = preparar();
    const r = await casos.registrarMovimiento({ sku: 'cam-001', tipo: 'entrada', cantidad: 3 });
    expect(r).toEqual({
      movimiento: { id: 1, tipo: 'entrada', cantidad: 3, fecha: '2026-12-08', creadoEn: 'ahora', sku: 'CAM-001' },
      stock: 8,
    });
  });

  it('SKU inexistente', async () => {
    const { casos } = preparar();
    await expect(casos.registrarMovimiento({ sku: 'NO', tipo: 'entrada', cantidad: 1 })).rejects.toMatchObject({
      codigo: 'NO_ENCONTRADO',
      message: 'No existe un producto con SKU NO',
    });
  });

  it('stock insuficiente: no registra nada', async () => {
    const { casos, filas, movimientos } = preparar(5);
    await expect(casos.registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 6 })).rejects.toMatchObject({
      codigo: 'STOCK_INSUFICIENTE',
      detalles: { disponible: 5 },
    });
    expect(filas[0].stock).toBe(5);
    expect(movimientos).toHaveLength(0);
  });

  it('rechaza una fecha futura o inexistente', async () => {
    const { casos } = preparar();
    await expect(casos.registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 1, fecha: '2026-12-09' })).rejects.toMatchObject({
      message: 'La fecha no puede ser posterior a hoy',
    });
    await expect(casos.registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 1, fecha: '2026-02-30' })).rejects.toMatchObject({
      message: 'La fecha no es válida',
    });
  });
});

describe('autor del movimiento', () => {
  it('registrarMovimiento pasa el usuarioId al repositorio', async () => {
    const { casos, movimientos } = preparar();
    await casos.registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 1 }, { usuarioId: 7 });
    expect(movimientos[0].usuarioId).toBe(7);
  });

  it('sin autor indicado queda null', async () => {
    const { casos, movimientos } = preparar();
    await casos.registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 1 });
    expect(movimientos[0].usuarioId).toBeNull();
  });

  it('un campo usuario en los datos no cambia el autor', async () => {
    const { casos, movimientos } = preparar();
    await casos.registrarMovimiento({ sku: 'CAM-001', tipo: 'entrada', cantidad: 1, usuario: 'otro', usuarioId: 99 }, { usuarioId: 7 });
    expect(movimientos[0].usuarioId).toBe(7);
  });
});
