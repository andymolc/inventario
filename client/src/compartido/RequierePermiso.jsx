import Aviso from './Aviso.jsx';
import { useSesion } from './sesion.js';

// Muestra la pantalla solo si el usuario tiene el permiso; si no, un aviso.
export default function RequierePermiso({ permiso, children }) {
  const { puede } = useSesion();
  if (puede(permiso)) return children;
  return (
    <section>
      <Aviso>No tienes permiso para ver esta página.</Aviso>
    </section>
  );
}
