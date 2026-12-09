import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../api/index.js';
import Aviso from '../../compartido/Aviso.jsx';
import Campo from '../../compartido/Campo.jsx';

export default function ProductoForm() {
  const { sku: skuEditado } = useParams();
  const esEdicion = skuEditado !== undefined;
  const navigate = useNavigate();

  const [categorias, setCategorias] = useState([]);
  const [datos, setDatos] = useState({ sku: '', nombre: '', categoriaId: '' });
  const [stock, setStock] = useState(null);
  const [error, setError] = useState('');
  const [erroresCampo, setErroresCampo] = useState({});
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api.categorias().then(setCategorias, (e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!esEdicion) return;
    api.producto(skuEditado).then(
      (p) => {
        setDatos({ sku: p.sku, nombre: p.nombre, categoriaId: String(p.categoriaId) });
        setStock(p.stock);
      },
      (e) => setError(e.message),
    );
  }, [esEdicion, skuEditado]);

  const cambiar = (campo) => (e) => setDatos((d) => ({ ...d, [campo]: e.target.value }));

  async function guardar(e) {
    e.preventDefault();
    setError('');
    setErroresCampo({});
    setGuardando(true);
    try {
      const categoriaId = datos.categoriaId === '' ? undefined : Number(datos.categoriaId);
      if (esEdicion) {
        await api.editarProducto(skuEditado, { nombre: datos.nombre, categoriaId });
      } else {
        await api.crearProducto({ sku: datos.sku, nombre: datos.nombre, categoriaId });
      }
      navigate('/productos');
    } catch (err) {
      setError(err.message);
      if (Array.isArray(err.detalles)) {
        setErroresCampo(Object.fromEntries(err.detalles.map((d) => [d.campo, d.mensaje])));
      }
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section>
      <h2>{esEdicion ? `Editar producto ${skuEditado}` : 'Nuevo producto'}</h2>
      <Aviso>{error}</Aviso>
      <form className="formulario" onSubmit={guardar} noValidate>
        <Campo
          id="sku"
          etiqueta="SKU"
          ayuda={esEdicion ? 'El SKU no se puede modificar.' : 'Usa un SKU por variante de talla o color, por ejemplo CAM-001-M-BLA.'}
          error={erroresCampo.sku}
        >
          <input name="sku" value={datos.sku} onChange={cambiar('sku')} disabled={esEdicion} />
        </Campo>
        <Campo id="nombre" etiqueta="Nombre" error={erroresCampo.nombre}>
          <input name="nombre" value={datos.nombre} onChange={cambiar('nombre')} />
        </Campo>
        <Campo id="categoriaId" etiqueta="Categoría" error={erroresCampo.categoriaId}>
          <select name="categoriaId" value={datos.categoriaId} onChange={cambiar('categoriaId')}>
            <option value="">Elige una categoría</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </Campo>
        {esEdicion && stock !== null && (
          <p className="nota">
            Stock actual: <strong>{stock}</strong>. El stock solo cambia registrando movimientos.
          </p>
        )}
        <div className="botones">
          <button type="submit" disabled={guardando}>
            {esEdicion ? 'Guardar cambios' : 'Crear producto'}
          </button>
          <Link to="/productos">Cancelar</Link>
        </div>
      </form>
    </section>
  );
}
