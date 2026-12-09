// Stock mínimo y reabastecimiento: reglas puras, sin acceso a datos.
// El stock mínimo es un umbral opcional (null = sin mínimo); nunca cambia el stock.
import { invalido } from './errores.js';
import { MAX_ENTERO } from './movimiento.js';

export const MENSAJE_MINIMO_INVALIDO = 'El stock mínimo debe ser un número entero mayor o igual que 0';

// Devuelve el mínimo como entero >= 0, o null si el valor no es válido.
// Acepta números o texto con solo dígitos ("8", " 0 ").
export function minimoValido(valor) {
  let numero;
  if (typeof valor === 'number') numero = valor;
  else if (typeof valor === 'string' && /^\d+$/.test(valor.trim())) numero = Number(valor.trim());
  else return null;
  return Number.isInteger(numero) && numero >= 0 && numero <= MAX_ENTERO ? numero : null;
}

// Normaliza el mínimo de un producto: null o undefined = sin mínimo; si no, un entero válido.
export function normalizarStockMinimo(valor) {
  if (valor === null || valor === undefined) return null;
  const minimo = minimoValido(valor);
  if (minimo === null) throw invalido('STOCK_MINIMO_INVALIDO', MENSAJE_MINIMO_INVALIDO);
  return minimo;
}

// Un producto está por reabastecer si tiene mínimo y su stock está en o por debajo de él.
export const porReabastecer = ({ stock, stockMinimo }) =>
  stockMinimo !== null && stockMinimo !== undefined && stock <= stockMinimo;

// Unidades que faltan para llegar al mínimo (0 si ya lo alcanza o no tiene mínimo).
export const faltantes = ({ stock, stockMinimo }) =>
  stockMinimo === null || stockMinimo === undefined ? 0 : Math.max(stockMinimo - stock, 0);

/**
 * Orden por urgencia de productos por reabastecer:
 * 1. menor cobertura (stock / mínimo); un stock 0 tiene cobertura 0;
 * 2. más unidades faltantes;
 * 3. SKU.
 * Compara la cobertura con productos cruzados para no dividir. Los productos
 * por reabastecer con mínimo 0 tienen stock 0, así que entran por la regla del stock 0.
 */
export function compararUrgencia(a, b) {
  const ceroA = a.stock === 0;
  const ceroB = b.stock === 0;
  if (ceroA !== ceroB) return ceroA ? -1 : 1;
  if (!ceroA) {
    // a.stock / a.min  vs  b.stock / b.min  ⇔  a.stock * b.min  vs  b.stock * a.min (mínimos > 0).
    const izquierda = BigInt(a.stock) * BigInt(b.stockMinimo);
    const derecha = BigInt(b.stock) * BigInt(a.stockMinimo);
    if (izquierda !== derecha) return izquierda < derecha ? -1 : 1;
  }
  const diferencia = faltantes(b) - faltantes(a);
  if (diferencia !== 0) return diferencia;
  return a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0;
}

// Filtra y ordena por urgencia; agrega las unidades faltantes a cada producto.
export function ordenarPorUrgencia(productos) {
  return productos
    .filter(porReabastecer)
    .sort(compararUrgencia)
    .map((p) => ({ ...p, faltantes: faltantes(p) }));
}
