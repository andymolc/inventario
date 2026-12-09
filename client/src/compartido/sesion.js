// Contexto de la sesión: quién está conectado y qué puede hacer.
// Lo provee features/sesion/ProveedorSesion.jsx; aquí solo vive el contexto,
// sin llamar a la API, para que lo usen el encabezado y las features.
import { createContext, useContext } from 'react';

// Nombres de los permisos (los define el servidor y llegan en la sesión).
export const PERMISOS = {
  CATALOGO_VER: 'catalogo.ver',
  PRODUCTOS_EDITAR: 'productos.editar',
  MOVIMIENTOS_REGISTRAR: 'movimientos.registrar',
  DASHBOARD_VER: 'dashboard.ver',
  CARGAS_USAR: 'cargas.usar',
};

export const SesionContexto = createContext(null);

// Sin proveedor (componentes probados por separado) no hay control de acceso:
// la API sigue siendo la que decide. En la aplicación siempre hay proveedor.
const SIN_PROVEEDOR = { usuario: null, puede: () => true, cerrarSesion: async () => {} };

/** @returns {{ usuario: {nombre:string, rol:string, permisos:string[]}|null, puede:(permiso:string)=>boolean, cerrarSesion:()=>Promise<void> }} */
export function useSesion() {
  return useContext(SesionContexto) ?? SIN_PROVEEDOR;
}
