// Casos de uso de la carga masiva: plantilla, vista previa y aplicación.
import { clavesDeCarga, validarFilasCarga } from '../domain/carga.js';
import { conflicto } from '../domain/errores.js';
import { claveSku } from '../domain/producto.js';
import { fechaDeMovimiento } from './movimientos.js';

export const PLANTILLA = Object.freeze({ nombre: 'plantilla-carga.csv', contenido: 'sku,cantidad\nCAM-001-M-BLA,10\n' });

// Quita el dato interno de grupos de una vista.
const vistaPublica = ({ filas, resumen }) => ({ filas, resumen });

/**
 * @param {{ uow: import('./puertos.js').UnidadDeTrabajo,
 *           reloj: import('./puertos.js').Reloj,
 *           lector: import('./puertos.js').LectorArchivos,
 *           productos: import('./puertos.js').RepositorioProductos }} deps
 */
export function crearCasosCargas({ uow, reloj, lector, productos }) {
  // Valida filas contra los productos actuales, sin bloquearlos.
  async function validar({ tipo, filas }) {
    const productosPorSku = await productos.buscarPorSkus(clavesDeCarga(filas));
    return validarFilasCarga({ tipo, filas, productosPorSku });
  }

  return {
    plantilla: () => PLANTILLA,

    validar,

    async previsualizar({ tipo, fecha, archivo }) {
      const { formato, filas } = await lector.leer(archivo.buffer, archivo.nombre);
      const vista = await validar({ tipo, filas });
      return { tipo, fecha: fecha ?? reloj.hoy(), formato, ...vistaPublica(vista) };
    },

    // Todo o nada: revalida con los productos bloqueados y, si no hay errores,
    // registra un movimiento por SKU, con el autor que indica el borde (usuarioId),
    // y fija los stocks mínimos que trae el archivo, en la misma transacción.
    async aplicar({ tipo, fecha: fechaPedida, filas }, { usuarioId = null } = {}) {
      const fecha = fechaDeMovimiento(fechaPedida, reloj.hoy());
      return uow.ejecutar(async ({ productos: repo, movimientos }) => {
        const productosPorSku = await repo.bloquearPorSkus(clavesDeCarga(filas));
        const vista = validarFilasCarga({ tipo, filas, productosPorSku });
        if (vista.resumen.conErrores > 0) {
          throw conflicto(
            'CARGA_CON_ERRORES',
            'La carga tiene errores y no se aplicó ningún movimiento. Corrige el archivo y vuelve a subirlo.',
            vistaPublica(vista),
          );
        }

        await repo.guardarStocks(
          vista.grupos.map((g) => ({ id: g.productoId, stock: productosPorSku.get(claveSku(g.sku)).stock + g.delta })),
        );
        const minimos = vista.grupos
          .filter((g) => g.stockMinimo !== undefined)
          .map((g) => ({ id: g.productoId, stockMinimo: g.stockMinimo }));
        if (minimos.length > 0) await repo.guardarMinimos(minimos);
        const insertados = await movimientos.insertarVarios({
          tipo,
          fecha,
          usuarioId,
          items: vista.grupos.map((g) => ({ productoId: g.productoId, cantidad: g.total })),
        });
        const skuPorId = new Map(vista.grupos.map((g) => [g.productoId, g.sku]));
        return {
          registrados: insertados.length,
          tipo,
          fecha,
          movimientos: insertados.map(({ productoId, ...m }) => ({ ...m, sku: skuPorId.get(productoId) })),
        };
      });
    },
  };
}
