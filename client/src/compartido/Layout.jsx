import Encabezado from './Encabezado.jsx';
import PiePagina from './PiePagina.jsx';

/**
 * Marco común de la aplicación: encabezado fijo, contenido y pie.
 * @param {{ usuario?: import('react').ReactNode, children: import('react').ReactNode }} props
 *   `usuario` se muestra a la derecha del encabezado (lo usará el login).
 */
export default function Layout({ usuario, children }) {
  return (
    <div className="app">
      <Encabezado usuario={usuario} />
      <main className="contenido franja">{children}</main>
      <PiePagina />
    </div>
  );
}
