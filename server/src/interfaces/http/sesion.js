// Sesión y permisos en el borde HTTP: cookie ↔ casos de uso de autenticación.
import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { DURACION_SESION_MS } from '../../application/autenticacion.js';
import { claveNombre } from '../../domain/usuario.js';
import { COOKIE_SESION, leerCookie } from './cookies.js';
import { ErrorApi } from './errores.js';
import { permisoDe } from './permisosRutas.js';

const opcionesCookie = (segura) => ({ httpOnly: true, sameSite: 'strict', secure: segura, path: '/' });

// Exige una sesión vigente y deja el usuario en req.usuario.
export const requiereSesion = (autenticacion) => async (req, res, next) => {
  req.usuario = await autenticacion.sesionActual(leerCookie(req, COOKIE_SESION));
  next();
};

// Comprueba el permiso de la ruta (tabla de permisosRutas.js).
export const autorizarRuta = (autenticacion) => (req, res, next) => {
  const permiso = permisoDe(req.method, req.originalUrl.split('?')[0]);
  if (permiso) autenticacion.autorizar(req.usuario, permiso);
  next();
};

// Límite de intentos de login: `maximo` fallos por usuario e IP cada `ventanaMs`.
// Los inicios de sesión correctos no cuentan.
export function limiteIntentosLogin({ ventanaMs = 15 * 60 * 1000, maximo = 5 } = {}) {
  return rateLimit({
    windowMs: ventanaMs,
    limit: maximo,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}|${claveNombre(req.body?.usuario)}`,
    handler: (req, res, next) => {
      next(
        new ErrorApi(429, 'DEMASIADOS_INTENTOS', 'Demasiados intentos de inicio de sesión. Espera unos minutos e inténtalo de nuevo.'),
      );
    },
  });
}

const datosPublicos = ({ nombre, rol, permisos }) => ({ nombre, rol, permisos });

// POST /api/sesion: la única ruta pública de la API.
export function rutaLogin({ autenticacion }, { cookieSegura, limiteLogin }) {
  const router = express.Router();
  router.post('/', express.json({ limit: '100kb' }), limiteIntentosLogin(limiteLogin), async (req, res) => {
    const { usuario, contrasena } = req.body ?? {};
    if (typeof usuario !== 'string' || typeof contrasena !== 'string') {
      throw new ErrorApi(400, 'VALIDACION', 'Indica usuario y contraseña');
    }
    const sesion = await autenticacion.iniciarSesion({ nombre: usuario, contrasena });
    res.cookie(COOKIE_SESION, sesion.token, { ...opcionesCookie(cookieSegura), maxAge: DURACION_SESION_MS });
    res.json({ usuario: sesion.usuario });
  });
  return router;
}

// GET y DELETE /api/sesion: requieren sesión (se montan después de requiereSesion).
export function rutasSesion({ autenticacion }, { cookieSegura }) {
  const router = express.Router();
  router.get('/', (req, res) => {
    res.json({ usuario: datosPublicos(req.usuario) });
  });
  router.delete('/', async (req, res) => {
    await autenticacion.cerrarSesion(leerCookie(req, COOKIE_SESION));
    res.clearCookie(COOKIE_SESION, opcionesCookie(cookieSegura));
    res.status(204).end();
  });
  return router;
}
