// Arma la aplicación Express a partir de los casos de uso.
import express from 'express';
import helmet from 'helmet';
import { crearEsquemas } from './esquemas.js';
import { erroresSubida, manejadorErrores, rutaNoEncontrada } from './errores.js';
import { rutasCargas } from './rutas/cargas.js';
import { rutasCategorias } from './rutas/categorias.js';
import { rutasDashboard } from './rutas/dashboard.js';
import { rutasMovimientos } from './rutas/movimientos.js';
import { rutasProductos } from './rutas/productos.js';
import { autorizarRuta, requiereSesion, rutaLogin, rutasSesion } from './sesion.js';

const RUTA_CARGA_GRANDE = '/api/cargas/aplicar';

/**
 * @param {{ casos: { autenticacion, catalogo, movimientos, cargas, dashboard },
 *           reloj: import('../../application/puertos.js').Reloj,
 *           opciones?: { cookieSegura?: boolean, limiteLogin?: { ventanaMs?: number, maximo?: number } } }} deps
 */
export function crearAppHttp({ casos, reloj, opciones = {} }) {
  const esquemas = crearEsquemas(reloj);
  const { cookieSegura = false, limiteLogin } = opciones;
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());

  // 1. Única ruta pública: el login.
  // El router solo atiende POST: GET y DELETE siguen de largo y exigen sesión.
  app.use('/api/sesion', rutaLogin(casos, { cookieSegura, limiteLogin }));

  // 2. Todo lo demás bajo /api exige sesión y el permiso de su ruta,
  //    antes de leer el cuerpo (incluidas las rutas inexistentes: 401 sin sesión).
  app.use('/api', requiereSesion(casos.autenticacion));
  app.use(autorizarRuta(casos.autenticacion));

  // 3. Cuerpos JSON: 100 KB, salvo la aplicación de una carga masiva (5000 filas).
  const jsonNormal = express.json({ limit: '100kb' });
  const jsonCarga = express.json({ limit: '5mb' });
  app.use((req, res, next) => (req.path === RUTA_CARGA_GRANDE ? jsonCarga : jsonNormal)(req, res, next));

  app.get('/api/salud', (req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/sesion', rutasSesion(casos, { cookieSegura }));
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
