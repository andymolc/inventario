import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();
export const api = () => request(app);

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
