// Reglas de un movimiento de stock.
import { invalido } from './errores.js';

export const TIPOS = Object.freeze(['entrada', 'salida']);

// Máximo de una columna integer de PostgreSQL: límite de cantidades y de stock.
export const MAX_ENTERO = 2_147_483_647;

export const esTipoValido = (tipo) => TIPOS.includes(tipo);

// Devuelve la cantidad como entero positivo, o null si no es válida.
// Acepta números o texto con solo dígitos ("10", " 7 ").
export function cantidadValida(valor) {
  let numero;
  if (typeof valor === 'number') numero = valor;
  else if (typeof valor === 'string' && /^\d+$/.test(valor.trim())) numero = Number(valor.trim());
  else return null;
  return Number.isInteger(numero) && numero > 0 && numero <= MAX_ENTERO ? numero : null;
}

// Variación de stock que produce un movimiento.
export function delta(tipo, cantidad) {
  if (!esTipoValido(tipo)) throw invalido('VALIDACION', 'El tipo debe ser entrada o salida');
  return tipo === 'entrada' ? cantidad : -cantidad;
}
