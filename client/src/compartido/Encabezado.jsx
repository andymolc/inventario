import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { PERMISOS, useSesion } from './sesion.js';

// Secciones de la navegación principal, con el permiso que exige cada una.
// `end` hace que Dashboard se resalte solo en `/`; las demás se resaltan también
// en sus subrutas (por ejemplo, /productos/nuevo).
const SECCIONES = [
  { a: '/', texto: 'Dashboard', end: true, permiso: PERMISOS.DASHBOARD_VER },
  { a: '/productos', texto: 'Productos', permiso: PERMISOS.CATALOGO_VER },
  { a: '/movimientos', texto: 'Movimientos', permiso: PERMISOS.MOVIMIENTOS_REGISTRAR },
  { a: '/cargas', texto: 'Carga masiva', permiso: PERMISOS.CARGAS_USAR },
];

function Logo() {
  return (
    <svg className="marca-logo" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="currentColor" />
      <path d="M7 9.5 12 7l5 2.5v6L12 18l-5-2.5z" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M7 9.5 12 12l5-2.5M12 12v6" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function IconoMenu({ abierto }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      {abierto ? (
        <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  );
}

/**
 * Encabezado fijo: marca, navegación principal (con menú plegable en pantallas angostas)
 * y espacio para el usuario conectado.
 * @param {{ usuario?: import('react').ReactNode, navegacion?: boolean }} props
 *   `usuario`: contenido del espacio del usuario (sin él, queda vacío).
 *   `navegacion`: false en pantallas sin sesión, como el login (sin menú ni enlaces).
 */
export default function Encabezado({ usuario = null, navegacion = true }) {
  const { puede } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const boton = useRef(null);
  const { pathname } = useLocation();

  // Cerrar el menú al cambiar de página.
  useEffect(() => {
    setAbierto(false);
  }, [pathname]);

  // Escape cierra el menú y devuelve el foco al botón.
  useEffect(() => {
    if (!abierto) return undefined;
    const alPresionar = (evento) => {
      if (evento.key === 'Escape') {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    document.addEventListener('keydown', alPresionar);
    return () => document.removeEventListener('keydown', alPresionar);
  }, [abierto]);

  return (
    <header className={`encabezado${abierto ? ' menu-abierto' : ''}`}>
      <div className="franja encabezado-franja">
        <h1 className="marca">
          <Link to="/">
            <Logo />
            Inventario
          </Link>
        </h1>
        {navegacion && (
          <>
            <button
              ref={boton}
              type="button"
              className="boton-menu"
              aria-label="Menú"
              aria-expanded={abierto}
              aria-controls="navegacion-principal"
              onClick={() => setAbierto((valor) => !valor)}
            >
              <IconoMenu abierto={abierto} />
            </button>
            <nav id="navegacion-principal" aria-label="Principal">
              {SECCIONES.filter((s) => puede(s.permiso)).map(({ a, texto, end }) => (
                <NavLink key={a} to={a} end={end} onClick={() => setAbierto(false)}>
                  {texto}
                </NavLink>
              ))}
            </nav>
          </>
        )}
        <div className="encabezado-usuario" data-testid="espacio-usuario">
          {usuario}
        </div>
      </div>
    </header>
  );
}
