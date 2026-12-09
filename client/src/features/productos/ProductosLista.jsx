import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/index.js';
import Aviso from '../../compartido/Aviso.jsx';
import { PERMISOS, useSesion } from '../../compartido/sesion.js';

export default function ProductosLista() {
  // El operador solo consulta: sin Nuevo, Editar ni Eliminar (la API también lo impide).
  const editable = useSesion().puede(PERMISOS.PRODUCTOS_EDITAR);
  const [categorias, setCategorias] = useState([]);
  const [categoriaId, setCategoriaId] = useState('');
  const [productos, setProductos] = useState(null);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    try {
      setProductos(await api.productos(categoriaId));
    } catch (e) {
      setError(e.message);
    }
  }, [categoriaId]);

  useEffect(() => {
    api.categorias().then(setCategorias, (e) => setError(e.message));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function eliminar(producto) {
    if (!window.confirm(`¿Eliminar el producto ${producto.sku} (${producto.nombre})?`)) return;
    setError('');
    try {
      await api.eliminarProducto(producto.sku);
      await cargar();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <section>
      <div className="barra">
        <h2>Productos</h2>
        {editable && (
          <Link className="boton" to="/productos/nuevo">
            Nuevo producto
          </Link>
        )}
      </div>

      <label className="filtro">
        Categoría{' '}
        <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
          <option value="">Todas</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </label>

      <Aviso>{error}</Aviso>

      {productos === null ? (
        <p>Cargando…</p>
      ) : productos.length === 0 ? (
        <p>No hay productos.</p>
      ) : (
        <div className="tabla-contenedor">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Nombre</th>
                <th>Categoría</th>
                <th className="numero">Stock</th>
                <th className="numero">Mínimo</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {productos.map((p) => (
                // Por reabastecer: fila en rojo y una etiqueta de texto (el color no es la única señal).
                <tr key={p.id} className={p.porReabastecer ? 'fila-alerta' : undefined}>
                  <td>{p.sku}</td>
                  <td>{p.nombre}</td>
                  <td>{p.categoria}</td>
                  <td className="numero">{p.stock}</td>
                  <td className="numero">
                    <span>{p.stockMinimo ?? ''}</span>
                    {p.porReabastecer && <span className="etiqueta-alerta">Por reabastecer</span>}
                  </td>
                  <td className="acciones">
                    <Link to={`/movimientos?sku=${encodeURIComponent(p.sku)}`}>Movimientos</Link>
                    {editable && (
                      <>
                        <Link to={`/productos/${encodeURIComponent(p.sku)}/editar`}>Editar</Link>
                        <button type="button" className="enlace peligro" onClick={() => eliminar(p)}>
                          Eliminar
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
