import { Route, Routes } from 'react-router';
import Layout from './compartido/Layout.jsx';
import RequierePermiso from './compartido/RequierePermiso.jsx';
import { PERMISOS } from './compartido/sesion.js';
import CargaMasiva from './features/cargas/CargaMasiva.jsx';
import Dashboard from './features/dashboard/Dashboard.jsx';
import Movimientos from './features/movimientos/Movimientos.jsx';
import ProductoForm from './features/productos/ProductoForm.jsx';
import ProductosLista from './features/productos/ProductosLista.jsx';
import MenuUsuario from './features/sesion/MenuUsuario.jsx';
import ProveedorSesion from './features/sesion/ProveedorSesion.jsx';

// Sin sesión, ProveedorSesion muestra el login en lugar de estas rutas.
export default function App() {
  return (
    <ProveedorSesion>
      <Layout usuario={<MenuUsuario />}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/productos" element={<ProductosLista />} />
          <Route
            path="/productos/nuevo"
            element={
              <RequierePermiso permiso={PERMISOS.PRODUCTOS_EDITAR}>
                <ProductoForm />
              </RequierePermiso>
            }
          />
          <Route
            path="/productos/:sku/editar"
            element={
              <RequierePermiso permiso={PERMISOS.PRODUCTOS_EDITAR}>
                <ProductoForm />
              </RequierePermiso>
            }
          />
          <Route path="/movimientos" element={<Movimientos />} />
          <Route
            path="/cargas"
            element={
              <RequierePermiso permiso={PERMISOS.CARGAS_USAR}>
                <CargaMasiva />
              </RequierePermiso>
            }
          />
          <Route path="*" element={<p>Página no encontrada.</p>} />
        </Routes>
      </Layout>
    </ProveedorSesion>
  );
}
