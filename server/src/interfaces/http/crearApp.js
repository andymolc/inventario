// Arma la aplicación Express a partir de los casos de uso.
import express from 'express';
import { crearEsquemas } from './esquemas.js';
import { erroresSubida, manejadorErrores, rutaNoEncontrada } from './errores.js';
import { rutasCargas } from './rutas/cargas.js';
import { rutasCategorias } from './rutas/categorias.js';
import { rutasDashboard } from './rutas/dashboard.js';
import { rutasMovimientos } from './rutas/movimientos.js';
import { rutasProductos } from './rutas/productos.js';

/**
 * @param {{ casos: { catalogo, movimientos, cargas, dashboard },
 *           reloj: import('../../application/puertos.js').Reloj }} deps
 */
export function crearAppHttp({ casos, reloj }) {
  const esquemas = crearEsquemas(reloj);
  const app = express();
  // 5 MB: una carga masiva aplicada puede traer hasta 5000 filas.
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/salud', (req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/categorias', rutasCategorias(casos));
  app.use('/api/productos', rutasProductos(casos, esquemas));
  app.use('/api/movimientos', rutasMovimientos(casos, esquemas));
  app.use('/api/cargas', rutasCargas(casos, esquemas));
  app.use('/api/dashboard', rutasDashboard(casos, esquemas));

  app.use(rutaNoEncontrada);
  app.use(erroresSubida);
  app.use(manejadorErrores);
  return app;
}
