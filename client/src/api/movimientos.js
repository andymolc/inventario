import { pedir, sku } from './cliente.js';

export const movimientos = (valor) => pedir(`/productos/${sku(valor)}/movimientos`);
export const registrarMovimiento = (datos) => pedir('/movimientos', { metodo: 'POST', cuerpo: datos });
