// Capa api: las features solo importan desde aquí.
import * as cargas from './cargas.js';
import { categorias } from './categorias.js';
import * as dashboard from './dashboard.js';
import * as movimientos from './movimientos.js';
import * as productos from './productos.js';
import * as sesion from './sesion.js';

export { alNoAutenticado, ErrorApi } from './cliente.js';
export { URL_PLANTILLA } from './cargas.js';

export const api = {
  categorias,
  productos: productos.productos,
  producto: productos.producto,
  crearProducto: productos.crearProducto,
  editarProducto: productos.editarProducto,
  eliminarProducto: productos.eliminarProducto,
  movimientos: movimientos.movimientos,
  registrarMovimiento: movimientos.registrarMovimiento,
  dashboardCategorias: dashboard.dashboardCategorias,
  dashboardRotacion: dashboard.dashboardRotacion,
  dashboardEstancados: dashboard.dashboardEstancados,
  dashboardReabastecer: dashboard.dashboardReabastecer,
  vistaPreviaCarga: cargas.vistaPreviaCarga,
  aplicarCarga: cargas.aplicarCarga,
  iniciarSesion: sesion.iniciarSesion,
  sesionActual: sesion.sesionActual,
  cerrarSesion: sesion.cerrarSesion,
};
