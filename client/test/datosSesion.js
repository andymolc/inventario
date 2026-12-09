// Usuarios de ejemplo tal como los devuelve GET /api/sesion.
export const USUARIO_ADMIN = {
  nombre: 'ana',
  rol: 'admin',
  permisos: ['catalogo.ver', 'productos.editar', 'movimientos.registrar', 'dashboard.ver', 'cargas.usar'],
};

export const USUARIO_OPERADOR = {
  nombre: 'luis',
  rol: 'operador',
  permisos: ['catalogo.ver', 'movimientos.registrar', 'dashboard.ver'],
};
