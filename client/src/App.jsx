import { NavLink, Route, Routes } from 'react-router';
import Movimientos from './pages/Movimientos.jsx';
import ProductoForm from './pages/ProductoForm.jsx';
import ProductosLista from './pages/ProductosLista.jsx';

export default function App() {
  return (
    <div className="app">
      <header>
        <h1>Inventario de ropa</h1>
        <nav>
          <NavLink to="/" end>
            Productos
          </NavLink>
          <NavLink to="/movimientos">Movimientos</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<ProductosLista />} />
          <Route path="/productos/nuevo" element={<ProductoForm />} />
          <Route path="/productos/:sku/editar" element={<ProductoForm />} />
          <Route path="/movimientos" element={<Movimientos />} />
          <Route path="*" element={<p>Página no encontrada.</p>} />
        </Routes>
      </main>
    </div>
  );
}
