import express from 'express';
import { manejadorErrores, rutaNoEncontrada } from './errores.js';
import { categoriasRouter } from './routes/categorias.js';
import { movimientosRouter } from './routes/movimientos.js';
import { productosRouter } from './routes/productos.js';

export function createApp() {
  const app = express();
  app.use(express.json());

  app.get('/api/salud', (req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/categorias', categoriasRouter);
  app.use('/api/productos', productosRouter);
  app.use('/api/movimientos', movimientosRouter);

  app.use(rutaNoEncontrada);
  app.use(manejadorErrores);
  return app;
}
