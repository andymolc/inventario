// Validación de una carga masiva: reglas puras, sin acceso a datos.
// La comparten la vista previa y la aplicación.
import { cantidadValida, MAX_ENTERO } from './movimiento.js';
import { claveSku, normalizarSku } from './producto.js';
import { MENSAJE_MINIMO_INVALIDO, minimoValido } from './reabastecimiento.js';

// Límites de una carga masiva.
export const MAX_FILAS = 5000;
export const MAX_BYTES = 2 * 1024 * 1024;

const error = (codigo, mensaje, extra = {}) => ({ codigo, mensaje, ...extra });

// Una celda de stock mínimo vacía no cambia el mínimo del producto.
const minimoVacio = (valor) => valor === undefined || valor === null || String(valor).trim() === '';

// Claves (SKU en minúsculas) de las filas con SKU no vacío, sin repetir.
export function clavesDeCarga(filas) {
  return [...new Set(filas.map((f) => claveSku(f.sku)).filter((c) => c !== ''))];
}

/**
 * Valida las filas de una carga.
 * - filas: [{ fila, sku, cantidad, stockMinimo? }]. stockMinimo solo existe si el archivo
 *   tiene la columna; una celda vacía ('') no cambia el mínimo.
 * - productosPorSku: Map de clave de SKU → { id, sku, nombre, stock, stockMinimo } con los productos existentes.
 * Devuelve { filas, resumen, grupos }, donde grupos tiene un elemento por SKU
 * con { productoId, sku, total, delta, stockMinimo? } para registrar un movimiento por SKU
 * y, si viene, fijar el mínimo.
 */
export function validarFilasCarga({ tipo, filas, productosPorSku }) {
  const resultado = filas.map((f) => ({
    fila: f.fila,
    sku: normalizarSku(f.sku),
    cantidad: f.cantidad,
    ...('stockMinimo' in f ? { stockMinimo: f.stockMinimo } : {}),
    errores: [],
    avisos: [],
  }));

  // 1. Validaciones por fila y agrupación por SKU.
  const grupos = new Map();
  for (const fila of resultado) {
    const cantidad = cantidadValida(fila.cantidad);
    if (cantidad === null) {
      fila.errores.push(error('CANTIDAD_INVALIDA', 'La cantidad debe ser un número entero mayor que 0'));
    } else {
      fila.cantidad = cantidad;
    }
    if ('stockMinimo' in fila && !minimoVacio(fila.stockMinimo)) {
      const minimo = minimoValido(fila.stockMinimo);
      if (minimo === null) fila.errores.push(error('STOCK_MINIMO_INVALIDO', MENSAJE_MINIMO_INVALIDO));
      else fila.stockMinimo = minimo;
    }
    if (fila.sku === '') {
      fila.errores.push(error('SKU_VACIO', 'El SKU está vacío'));
      continue;
    }
    const clave = claveSku(fila.sku);
    if (!grupos.has(clave)) grupos.set(clave, { filas: [], total: 0 });
    const grupo = grupos.get(clave);
    grupo.filas.push(fila);
    if (cantidad !== null) grupo.total += cantidad;
  }

  // 2. Validaciones por SKU: existencia, repetidos, mínimo y stock contra el total.
  const gruposValidos = [];
  for (const [clave, grupo] of grupos) {
    const producto = productosPorSku.get(clave);
    const repetido = grupo.filas.length > 1;

    // Mínimos válidos indicados para este SKU: todos deben coincidir.
    const conMinimo = grupo.filas.filter((f) => typeof f.stockMinimo === 'number');
    const minimos = [...new Set(conMinimo.map((f) => f.stockMinimo))];
    if (minimos.length > 1) {
      const numeros = conMinimo.map((f) => f.fila);
      const errorMinimo = error(
        'STOCK_MINIMO_DISTINTO',
        `El SKU tiene stocks mínimos distintos en las filas ${numeros.join(', ')}`,
        { filas: numeros },
      );
      for (const f of conMinimo) f.errores.push(errorMinimo);
    }
    const stockMinimo = minimos.length === 1 ? minimos[0] : undefined;
    if (repetido) {
      const numeros = grupo.filas.map((f) => f.fila);
      const aviso = error(
        'SKU_REPETIDO',
        `SKU repetido en las filas ${numeros.join(', ')}: se suman ${grupo.total} unidades en un solo movimiento`,
        { filas: numeros, total: grupo.total },
      );
      for (const f of grupo.filas) f.avisos.push(aviso);
    }

    if (!producto) {
      for (const f of grupo.filas) f.errores.push(error('SKU_INEXISTENTE', 'SKU inexistente'));
      continue;
    }

    const delta = tipo === 'salida' ? -grupo.total : grupo.total;
    const resultante = producto.stock + delta;
    let errorStock = null;
    if (resultante < 0) {
      errorStock = error(
        'STOCK_INSUFICIENTE',
        repetido
          ? `Stock insuficiente: el total del SKU es ${grupo.total} y hay ${producto.stock} disponibles`
          : `Stock insuficiente: hay ${producto.stock} disponibles`,
        { disponible: producto.stock, total: grupo.total },
      );
    } else if (resultante > MAX_ENTERO) {
      errorStock = error('STOCK_FUERA_DE_RANGO', 'El stock resultante supera el máximo permitido');
    }

    for (const f of grupo.filas) {
      f.producto = { sku: producto.sku, nombre: producto.nombre };
      f.stockActual = producto.stock;
      if ('stockMinimo' in f) {
        f.stockMinimoActual = producto.stockMinimo ?? null;
        f.stockMinimoNuevo = stockMinimo ?? producto.stockMinimo ?? null;
      }
      if (errorStock) {
        if (typeof f.cantidad === 'number') f.errores.push(errorStock);
      } else {
        f.stockResultante = resultante;
      }
    }
    if (!errorStock && grupo.filas.every((f) => f.errores.length === 0)) {
      gruposValidos.push({
        productoId: producto.id,
        sku: producto.sku,
        total: grupo.total,
        delta,
        ...(stockMinimo === undefined ? {} : { stockMinimo }),
      });
    }
  }

  const validas = resultado.filter((f) => f.errores.length === 0);
  return {
    filas: resultado,
    resumen: {
      validas: validas.length,
      conErrores: resultado.length - validas.length,
      unidades: validas.reduce((suma, f) => suma + f.cantidad, 0),
      movimientos: gruposValidos.length,
    },
    grupos: gruposValidos,
  };
}
