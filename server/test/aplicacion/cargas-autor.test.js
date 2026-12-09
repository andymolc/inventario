// El autor de una carga masiva llega a insertarVarios.
import { describe, expect, it } from 'vitest';
import { crearCasosCargas } from '../../src/application/cargas.js';

describe('aplicar carga con autor', () => {
  it('pasa usuarioId a insertarVarios', async () => {
    const llamadas = [];
    const repos = {
      productos: {
        bloquearPorSkus: async () => new Map([['cam-001', { id: 1, sku: 'CAM-001', nombre: 'Camisa', stock: 0 }]]),
        guardarStocks: async () => {},
      },
      movimientos: {
        insertarVarios: async (args) => {
          llamadas.push(args);
          return [{ id: 1, productoId: 1, tipo: 'entrada', cantidad: 2, fecha: '2026-12-08' }];
        },
      },
    };
    const casos = crearCasosCargas({ uow: { ejecutar: (fn) => fn(repos) }, reloj: { hoy: () => '2026-12-08' } });
    await casos.aplicar({ tipo: 'entrada', filas: [{ fila: 2, sku: 'CAM-001', cantidad: 2 }] }, { usuarioId: 5 });
    expect(llamadas).toEqual([expect.objectContaining({ usuarioId: 5, tipo: 'entrada', fecha: '2026-12-08' })]);
  });
});
