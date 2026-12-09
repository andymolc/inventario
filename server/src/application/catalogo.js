// Casos de uso del catálogo: categorías y productos.
import { conflicto, invalido, noEncontrado, validacion } from '../domain/errores.js';
import { mismoSku, normalizarNombre, normalizarSku } from '../domain/producto.js';
import { normalizarStockMinimo } from '../domain/reabastecimiento.js';

const stockNoEditable = () =>
  invalido('STOCK_NO_EDITABLE', 'El stock no se puede fijar ni editar: solo cambia con movimientos');

/**
 * @param {{ categorias: import('./puertos.js').RepositorioCategorias,
 *           productos: import('./puertos.js').RepositorioProductos,
 *           movimientos: import('./puertos.js').RepositorioMovimientos }} deps
 */
export function crearCatalogo({ categorias, productos, movimientos }) {
  async function verificarCategoria(id) {
    if (!(await categorias.existe(id))) {
      throw validacion('La categoría no existe', [{ campo: 'categoriaId', mensaje: 'La categoría no existe' }]);
    }
  }

  async function obtenerProducto(sku) {
    const producto = await productos.buscarPorSku(sku);
    if (!producto) throw noEncontrado(`No existe un producto con SKU ${sku}`);
    return producto;
  }

  return {
    listarCategorias: () => categorias.listar(),

    listarProductos: ({ categoriaId } = {}) => productos.listar({ categoriaId }),

    obtenerProducto,

    async historial(sku) {
      const producto = await obtenerProducto(sku);
      return movimientos.historial(producto.id);
    },

    /**
     * Alta de un producto. El stock empieza en 0: solo cambia con movimientos.
     * El stock mínimo es opcional: si no viene, el producto queda sin mínimo.
     * @param {object} cuerpo Entrada sin validar.
     * @param {import('./puertos.js').ValidadorEntrada<{sku:string,nombre:string,categoriaId:number,stockMinimo?:number|null}>} validar
     */
    async crearProducto(cuerpo, validar) {
      if ('stock' in cuerpo && cuerpo.stock !== 0) throw stockNoEditable();
      const datos = validar(cuerpo);
      const sku = normalizarSku(datos.sku);
      await verificarCategoria(datos.categoriaId);
      if (await productos.existeSku(sku)) throw conflicto('SKU_DUPLICADO', `Ya existe un producto con SKU ${sku}`);
      await productos.crear({
        sku,
        nombre: normalizarNombre(datos.nombre),
        categoriaId: datos.categoriaId,
        stockMinimo: normalizarStockMinimo(datos.stockMinimo),
      });
      return obtenerProducto(sku);
    },

    /**
     * Edición de nombre, categoría y stock mínimo. El SKU y el stock no se editan.
     * stockMinimo ausente no cambia el mínimo; null lo quita.
     * @param {string} sku
     * @param {object} cuerpo Entrada sin validar.
     * @param {import('./puertos.js').ValidadorEntrada<{nombre?:string,categoriaId?:number,stockMinimo?:number|null}>} validar
     */
    async editarProducto(sku, cuerpo, validar) {
      const actual = await obtenerProducto(sku);
      if ('stock' in cuerpo) throw stockNoEditable();
      if ('sku' in cuerpo && !mismoSku(String(cuerpo.sku), actual.sku)) {
        throw invalido('SKU_NO_EDITABLE', 'El SKU no se puede modificar');
      }
      const datos = validar(cuerpo);
      if (datos.categoriaId !== undefined) await verificarCategoria(datos.categoriaId);
      await productos.actualizar(actual.id, {
        nombre: datos.nombre === undefined ? undefined : normalizarNombre(datos.nombre),
        categoriaId: datos.categoriaId,
        stockMinimo: datos.stockMinimo === undefined ? undefined : normalizarStockMinimo(datos.stockMinimo),
      });
      return obtenerProducto(actual.sku);
    },

    // Un producto con movimientos no se elimina: su historial debe conservarse.
    async eliminarProducto(sku) {
      const actual = await obtenerProducto(sku);
      if (await movimientos.existeParaProducto(actual.id)) {
        throw conflicto('PRODUCTO_CON_MOVIMIENTOS', `No se puede eliminar ${actual.sku}: tiene movimientos registrados`);
      }
      await productos.eliminar(actual.id);
    },
  };
}
