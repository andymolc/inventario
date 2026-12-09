// Qué permiso exige cada ruta de la API (ver la tabla en docs/seguridad.md).
// Se evalúa justo después de comprobar la sesión y antes de leer el cuerpo,
// de modo que un rol sin permiso recibe 403 aunque su petición sea inválida.
import { PERMISOS } from '../../domain/permisos.js';

const P = PERMISOS;
const LECTURA = ['GET', 'HEAD'];
const ESCRITURA = ['POST', 'PUT', 'PATCH', 'DELETE'];

// [métodos ('*' = todos), patrón de la ruta, permiso]
export const REGLAS = [
  [LECTURA, /^\/api\/salud\/?$/, P.CATALOGO_VER],
  [LECTURA, /^\/api\/categorias(\/|$)/, P.CATALOGO_VER],
  [LECTURA, /^\/api\/productos(\/|$)/, P.CATALOGO_VER],
  [ESCRITURA, /^\/api\/productos(\/|$)/, P.PRODUCTOS_EDITAR],
  [['POST'], /^\/api\/movimientos\/?$/, P.MOVIMIENTOS_REGISTRAR],
  [LECTURA, /^\/api\/dashboard(\/|$)/, P.DASHBOARD_VER],
  ['*', /^\/api\/cargas(\/|$)/, P.CARGAS_USAR],
];

// Permiso que exige una petición, o null si solo exige sesión (por ejemplo,
// /api/sesion) o si la ruta no existe (responderá 404).
export function permisoDe(metodo, ruta) {
  const regla = REGLAS.find(([metodos, patron]) => (metodos === '*' || metodos.includes(metodo)) && patron.test(ruta));
  return regla ? regla[2] : null;
}
