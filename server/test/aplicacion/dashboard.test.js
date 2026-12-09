import { describe, expect, it, vi } from 'vitest';
import { crearCasosDashboard } from '../../src/application/dashboard.js';

describe('casos del dashboard', () => {
  const dashboard = {
    unidadesPorCategoria: vi.fn(async () => [
      { id: 1, nombre: 'telas', unidades: 4 },
      { id: 2, nombre: 'camisas', unidades: 6 },
    ]),
    rotacion: vi.fn(async () => [{ sku: 'A' }]),
    estancados: vi.fn(async () => []),
    reabastecer: vi.fn(async () => [
      { sku: 'C-1', nombre: 'C', categoria: 'camisas', stock: 9, stockMinimo: 10 },
      { sku: 'A-1', nombre: 'A', categoria: 'camisas', stock: 0, stockMinimo: 5 },
      { sku: 'B-1', nombre: 'B', categoria: 'zapatos', stock: 2, stockMinimo: 10 },
    ]),
  };
  const casos = crearCasosDashboard({ dashboard, reloj: { hoy: () => '2026-12-08' } });

  it('suma el total de unidades', async () => {
    expect((await casos.unidadesPorCategoria()).total).toBe(10);
  });

  it('pasa la fecha del reloj y los días al repositorio', async () => {
    expect(await casos.altaRotacion(7)).toEqual({ dias: 7, hasta: '2026-12-08', productos: [{ sku: 'A' }] });
    expect(dashboard.rotacion).toHaveBeenCalledWith({ hoy: '2026-12-08', dias: 7 });
    expect(await casos.estancados(60)).toEqual({ dias: 60, hasta: '2026-12-08', productos: [] });
    expect(dashboard.estancados).toHaveBeenCalledWith({ hoy: '2026-12-08', dias: 60 });
  });

  it('ordena los productos por reabastecer por urgencia y cuenta el total', async () => {
    const r = await casos.porReabastecer();
    expect(r.total).toBe(3);
    expect(r.productos.map((p) => [p.sku, p.faltantes])).toEqual([
      ['A-1', 5],
      ['B-1', 8],
      ['C-1', 1],
    ]);
    expect(r.productos[0]).toMatchObject({ nombre: 'A', categoria: 'camisas', stock: 0, stockMinimo: 5 });
  });
});
