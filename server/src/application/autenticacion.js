// Casos de uso de autenticación: login, sesión actual, logout, alta de cuentas
// y autorización. No conocen cookies, Express ni argon2: usan puertos.
import { conflicto, noAutenticado, sinPermiso } from '../domain/errores.js';
import { permisosDe, puede } from '../domain/permisos.js';
import { normalizarNombre, validarContrasena, validarNombre, validarRol } from '../domain/usuario.js';

export const DURACION_SESION_MS = 8 * 60 * 60 * 1000;

const credencialesInvalidas = () => noAutenticado('CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos');
const publico = ({ nombre, rol }) => ({ nombre, rol, permisos: permisosDe(rol) });

/**
 * @param {{ usuarios: import('./puertos.js').RepositorioUsuarios,
 *           sesiones: import('./puertos.js').RepositorioSesiones,
 *           hasher: import('./puertos.js').Hasher,
 *           tokens: import('./puertos.js').GeneradorTokens,
 *           reloj: import('./puertos.js').Reloj }} deps
 */
export function crearCasosAutenticacion({ usuarios, sesiones, hasher, tokens, reloj }) {
  // Hash señuelo de un texto aleatorio que nadie conoce: con un usuario inexistente
  // se verifica igual contra él, para que el tiempo no revele si el usuario existe.
  let senuelo;
  const hashSenuelo = () => (senuelo ??= hasher.hash(tokens.nuevo()));

  return {
    async iniciarSesion({ nombre, contrasena }) {
      const texto = typeof contrasena === 'string' ? contrasena : '';
      const usuario = await usuarios.buscarPorNombre(normalizarNombre(nombre));
      const valida = await hasher.verificar(usuario ? usuario.hash : await hashSenuelo(), texto);
      if (!usuario || !valida) throw credencialesInvalidas();

      const ahora = reloj.ahora();
      const expiraEn = new Date(ahora.getTime() + DURACION_SESION_MS);
      const token = tokens.nuevo();
      await sesiones.borrarVencidas(ahora);
      await sesiones.crear({ tokenHash: tokens.huella(token), usuarioId: usuario.id, creadaEn: ahora, expiraEn });
      return { token, expiraEn, usuario: publico(usuario) };
    },

    // Usuario de la sesión vigente: { id, nombre, rol, permisos }. Lanza NoAutenticado si no hay.
    async sesionActual(token) {
      if (!token) throw noAutenticado();
      const sesion = await sesiones.buscarVigente(tokens.huella(token), reloj.ahora());
      if (!sesion) throw noAutenticado();
      return { id: sesion.id, ...publico(sesion) };
    },

    async cerrarSesion(token) {
      if (token) await sesiones.borrar(tokens.huella(token));
    },

    async crearUsuario({ nombre, contrasena, rol }) {
      const limpio = validarNombre(nombre);
      validarContrasena(contrasena, limpio);
      validarRol(rol);
      if (await usuarios.buscarPorNombre(limpio)) {
        throw conflicto('USUARIO_EXISTENTE', `Ya existe el usuario ${limpio}`);
      }
      const creado = await usuarios.crear({ nombre: limpio, hash: await hasher.hash(contrasena), rol });
      return { id: creado.id, nombre: creado.nombre, rol: creado.rol };
    },

    async hayUsuarios() {
      return (await usuarios.contar()) > 0;
    },

    autorizar(usuario, permiso) {
      if (!usuario || !puede(usuario.rol, permiso)) throw sinPermiso();
    },
  };
}
