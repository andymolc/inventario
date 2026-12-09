import { VERSION_APP } from './version.js';

export default function PiePagina() {
  return (
    <footer className="pie">
      <p className="franja pie-franja">
        Inventario © 2026 · <span className="pie-version">v{VERSION_APP}</span>
      </p>
    </footer>
  );
}
