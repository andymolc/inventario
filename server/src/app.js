import express from 'express';
import { manejadorErrores, rutaNoEncontrada } from './errores.js';
import { cargasRouter, erroresSubida } from './routes/cargas.js';
import { categoriasRouter } from './routes/categorias.js';
import { dashboardRouter } from './routes/dashboard.js';
import { movimientosRouter } from './routes/movimientos.js';
import { productosRouter } from './routes/productos.js';

export function createApp() {
  const app = express();
  // 5 MB: una carga masiva aplicada puede traer hasta 5000 filas.
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/salud', (req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/categorias', categoriasRouter);
  app.use('/api/productos', productosRouter);
  app.use('/api/movimientos', movimientosRouter);
  app.use('/api/cargas', cargasRouter);
  app.use('/api/dashboard', dashboardRouter);

  app.use(rutaNoEncontrada);
  app.use(erroresSubida);
  app.use(manejadorErrores);
  return app;
}
