import { ErrorApi } from '../src/api/index.js';

export const categorias = [
  { id: 1, nombre: 'telas' },
  { id: 2, nombre: 'camisas' },
  { id: 3, nombre: 'pantalones' },
  { id: 4, nombre: 'zapatos' },
  { id: 5, nombre: 'sombreros' },
];

export const camisa = { id: 1, sku: 'CAM-001', nombre: 'Camisa Oxford blanca', categoriaId: 2, categoria: 'camisas', stock: 10 };
export const zapato = { id: 2, sku: 'ZAP-001', nombre: 'Zapato de cuero', categoriaId: 4, categoria: 'zapatos', stock: 3 };

export const errorApi = (status, codigo, mensaje, detalles) => new ErrorApi(status, codigo, mensaje, detalles);
