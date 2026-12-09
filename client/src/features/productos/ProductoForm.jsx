import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../../api/index.js';
import Aviso from '../../compartido/Aviso.jsx';
import Campo from '../../compartido/Campo.jsx';

// Texto del campo → valor para la API: '' = sin mínimo (null); un número se envía como número;
// cualquier otra cosa se envía tal cual para que la API la rechace con su mensaje.
function valorMinimo(texto) {
  const limpio = texto.trim();
  if (limpio === '') return null;
  return /^-?\d+(\.\d+)?$/.test(limpio) ? Number(limpio) : limpio;
}

export default function ProductoForm() {
  const { sku: skuEditado } = useParams();
  const esEdicion = skuEditado !== undefined;
  const navigate = useNavigate();

  const [categorias, setCategorias] = useState([]);
  const [datos, setDatos] = useState({ sku: '', nombre: '', categoriaId: '' });
  const [stock, setStock] = useState(null);
  // Stock mínimo como texto del campo; el inicial sirve para enviarlo solo si cambió.
  const [minimo, setMinimo] = useState('');
  const [minimoInicial, setMinimoInicial] = useState('');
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
        const actual = p.stockMinimo === null || p.stockMinimo === undefined ? '' : String(p.stockMinimo);
        setMinimo(actual);
        setMinimoInicial(actual);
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
        const cambios = { nombre: datos.nombre, categoriaId };
        if (minimo.trim() !== minimoInicial) cambios.stockMinimo = valorMinimo(minimo);
        await api.editarProducto(skuEditado, cambios);
      } else {
        const nuevo = { sku: datos.sku, nombre: datos.nombre, categoriaId };
        if (minimo.trim() !== '') nuevo.stockMinimo = valorMinimo(minimo);
        await api.crearProducto(nuevo);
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
        <Campo
          id="stockMinimo"
          etiqueta="Mínimo para reabastecer (opcional)"
          ayuda="Stock mínimo: si el stock llega a este número o baja de él, el producto se marca para reabastecer. Déjalo vacío para no usar mínimo."
          error={erroresCampo.stockMinimo}
        >
          <input name="stockMinimo" inputMode="numeric" value={minimo} onChange={(e) => setMinimo(e.target.value)} />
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
