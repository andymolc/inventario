// Casos de uso de movimientos de stock.
import { noEncontrado, validacion } from '../domain/errores.js';
import { esFechaReal, esFutura } from '../domain/fecha.js';
import { normalizarSku } from '../domain/producto.js';

// Comprueba la fecha de un movimiento (si se indicó) o devuelve la de hoy.
export function fechaDeMovimiento(fecha, hoy) {
  if (fecha === undefined) return hoy;
  if (!esFechaReal(fecha)) throw validacion('La fecha no es válida', [{ campo: 'fecha', mensaje: 'La fecha no es válida' }]);
  if (esFutura(fecha, hoy)) {
    throw validacion('La fecha no puede ser posterior a hoy', [{ campo: 'fecha', mensaje: 'La fecha no puede ser posterior a hoy' }]);
  }
  return fecha;
}

/**
 * @param {{ uow: import('./puertos.js').UnidadDeTrabajo, reloj: import('./puertos.js').Reloj }} deps
 */
export function crearCasosMovimientos({ uow, reloj }) {
  return {
    /**
     * Registra una entrada o salida y actualiza el stock en una transacción.
     * El producto queda bloqueado mientras se decide: dos salidas simultáneas
     * se ejecutan una tras otra y la segunda ve el stock ya descontado.
     * El autor (usuarioId) lo pone el borde desde la sesión, nunca el cuerpo.
     */
    async registrarMovimiento({ sku, tipo, cantidad, fecha }, { usuarioId = null } = {}) {
      const fechaMovimiento = fechaDeMovimiento(fecha, reloj.hoy());
      const skuBuscado = normalizarSku(sku);
      return uow.ejecutar(async ({ productos, movimientos }) => {
        const producto = await productos.bloquearPorSku(skuBuscado);
        if (!producto) throw noEncontrado(`No existe un producto con SKU ${skuBuscado}`);
        producto.aplicarMovimiento(tipo, cantidad);
        await productos.guardarStock(producto);
        const movimiento = await movimientos.insertar({
          productoId: producto.id,
          tipo,
          cantidad,
          fecha: fechaMovimiento,
          usuarioId,
        });
        return { movimiento: { ...movimiento, sku: producto.sku }, stock: producto.stock };
      });
    },
  };
}
