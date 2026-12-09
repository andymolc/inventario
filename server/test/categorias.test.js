import { describe, expect, it } from 'vitest';
import { api } from './helpers.js';

describe('GET /api/categorias', () => {
  it('devuelve exactamente las cinco categorías iniciales', async () => {
    const res = await api().get('/api/categorias');
    expect(res.status).toBe(200);
    expect(res.body.map((c) => c.nombre)).toEqual(['telas', 'camisas', 'pantalones', 'zapatos', 'sombreros']);
  });
});
