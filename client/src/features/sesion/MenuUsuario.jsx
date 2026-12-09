import { useState } from 'react';
import { useSesion } from '../../compartido/sesion.js';

// Usuario conectado, su rol y el botón para cerrar sesión (va en el encabezado).
export default function MenuUsuario() {
  const { usuario, cerrarSesion } = useSesion();
  const [cerrando, setCerrando] = useState(false);
  if (!usuario) return null;
  return (
    <>
      <span className="usuario-datos">
        <span className="usuario-nombre">{usuario.nombre}</span>
        <span className="usuario-rol">{usuario.rol}</span>
      </span>
      <button
        type="button"
        className="boton-salir"
        disabled={cerrando}
        onClick={async () => {
          setCerrando(true);
          await cerrarSesion();
        }}
      >
        Cerrar sesión
      </button>
    </>
  );
}
