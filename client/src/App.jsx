import { NavLink, Route, Routes } from 'react-router';
import CargaMasiva from './features/cargas/CargaMasiva.jsx';
import Dashboard from './features/dashboard/Dashboard.jsx';
import Movimientos from './features/movimientos/Movimientos.jsx';
import ProductoForm from './features/productos/ProductoForm.jsx';
import ProductosLista from './features/productos/ProductosLista.jsx';

export default function App() {
  return (
    <div className="app">
      <header>
        <h1>Inventario de ropa</h1>
        <nav>
          <NavLink to="/" end>
            Dashboard
          </NavLink>
          <NavLink to="/productos" end>
            Productos
          </NavLink>
          <NavLink to="/movimientos">Movimientos</NavLink>
          <NavLink to="/cargas">Carga masiva</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/productos" element={<ProductosLista />} />
          <Route path="/productos/nuevo" element={<ProductoForm />} />
          <Route path="/productos/:sku/editar" element={<ProductoForm />} />
          <Route path="/movimientos" element={<Movimientos />} />
          <Route path="/cargas" element={<CargaMasiva />} />
          <Route path="*" element={<p>Página no encontrada.</p>} />
        </Routes>
      </main>
    </div>
  );
}
