// Reglas de las cuentas de usuario.
import { invalido } from './errores.js';
import { esRolValido, ROLES } from './permisos.js';

export const MIN_CONTRASENA = 10;
export const MAX_CONTRASENA = 256;
export const FORMATO_NOMBRE = /^[\p{L}\p{N}._-]{3,50}$/u;

export const normalizarNombre = (nombre) => String(nombre ?? '').trim();
// Clave de unicidad: los nombres no distinguen mayúsculas.
export const claveNombre = (nombre) => normalizarNombre(nombre).toLowerCase();

const error = (campo, mensaje) => invalido('VALIDACION', mensaje, [{ campo, mensaje }]);

export function validarNombre(nombre) {
  const limpio = normalizarNombre(nombre);
  if (!FORMATO_NOMBRE.test(limpio)) {
    throw error('nombre', 'El usuario debe tener de 3 a 50 caracteres: letras, números, punto, guion o guion bajo');
  }
  return limpio;
}

export function validarContrasena(contrasena, nombre) {
  if (typeof contrasena !== 'string' || contrasena.length < MIN_CONTRASENA) {
    throw error('contrasena', `La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres`);
  }
  if (contrasena.length > MAX_CONTRASENA) {
    throw error('contrasena', `La contraseña no puede tener más de ${MAX_CONTRASENA} caracteres`);
  }
  if (claveNombre(contrasena) === claveNombre(nombre)) {
    throw error('contrasena', 'La contraseña no puede ser igual al usuario');
  }
}

export function validarRol(rol) {
  if (!esRolValido(rol)) throw error('rol', `El rol debe ser ${ROLES.join(' u ')}`);
  return rol;
}
