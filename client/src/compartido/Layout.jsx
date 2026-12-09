import Encabezado from './Encabezado.jsx';
import PiePagina from './PiePagina.jsx';

/**
 * Marco común de la aplicación: encabezado fijo, contenido y pie.
 * @param {{ usuario?: import('react').ReactNode, sinNavegacion?: boolean, children: import('react').ReactNode }} props
 *   `usuario` se muestra a la derecha del encabezado (el menú del usuario conectado).
 *   `sinNavegacion` oculta la navegación (pantalla de inicio de sesión).
 */
export default function Layout({ usuario, sinNavegacion = false, children }) {
  return (
    <div className="app">
      <Encabezado usuario={usuario} navegacion={!sinNavegacion} />
      <main className="contenido franja">{children}</main>
      <PiePagina />
    </div>
  );
}
