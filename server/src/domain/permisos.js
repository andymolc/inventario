// Roles y permisos: el único lugar donde se decide qué puede hacer cada rol.
// La API los aplica en cada ruta y la interfaz los recibe en la sesión.

export const ROLES = ['admin', 'operador'];

export const PERMISOS = {
  CATALOGO_VER: 'catalogo.ver', // categorías, productos e historial
  PRODUCTOS_EDITAR: 'productos.editar', // crear, editar y eliminar productos
  MOVIMIENTOS_REGISTRAR: 'movimientos.registrar',
  DASHBOARD_VER: 'dashboard.ver',
  CARGAS_USAR: 'cargas.usar', // plantilla, vista previa y aplicación
};

const TODOS = Object.values(PERMISOS);

export const PERMISOS_POR_ROL = {
  admin: TODOS,
  operador: [PERMISOS.CATALOGO_VER, PERMISOS.MOVIMIENTOS_REGISTRAR, PERMISOS.DASHBOARD_VER],
};

export const esRolValido = (rol) => ROLES.includes(rol);

// Lista de permisos de un rol (vacía si el rol no existe).
export const permisosDe = (rol) => [...(PERMISOS_POR_ROL[rol] ?? [])];

export const puede = (rol, permiso) => (PERMISOS_POR_ROL[rol] ?? []).includes(permiso);
