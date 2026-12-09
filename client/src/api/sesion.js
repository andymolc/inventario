import { pedir } from './cliente.js';

// Devuelven { usuario: { nombre, rol, permisos } }.
export const iniciarSesion = (usuario, contrasena) =>
  pedir('/sesion', { metodo: 'POST', cuerpo: { usuario, contrasena }, avisarSinSesion: false });
export const sesionActual = () => pedir('/sesion', { avisarSinSesion: false });
export const cerrarSesion = () => pedir('/sesion', { metodo: 'DELETE', avisarSinSesion: false });
