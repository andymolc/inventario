import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../api.js';
import Aviso from '../components/Aviso.jsx';
import Campo from '../components/Campo.jsx';

// Fecha local de hoy en formato YYYY-MM-DD.
export function hoyLocal(ahora = new Date()) {
  const a = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, '0');
  const d = String(ahora.getDate()).padStart(2, '0');
  return `${a}-${m}-${d}`;
}

const formularioInicial = () => ({ tipo: 'entrada', cantidad: '', fecha: hoyLocal() });

export default function Movimientos() {
  const [params, setParams] = useSearchParams();
  const sku = params.get('sku') ?? '';

  const [productos, setProductos] = useState([]);
  const [producto, setProducto] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [form, setForm] = useState(formularioInicial);
  const [error, setError] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    api.productos().then(setProductos, (e) => setError(e.message));
  }, []);

  const cargarProducto = useCallback(async (valor) => {
    if (!valor) {
      setProducto(null);
      setHistorial([]);
      return;
    }
    try {
      const [p, h] = await Promise.all([api.producto(valor), api.movimientos(valor)]);
      setProducto(p);
      setHistorial(h);
    } catch (e) {
      setProducto(null);
      setHistorial([]);
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    cargarProducto(sku);
  }, [sku, cargarProducto]);

  function elegirProducto(e) {
    setError('');
    setConfirmacion('');
    setParams(e.target.value ? { sku: e.target.value } : {});
  }

  const cambiar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  async function registrar(e) {
    e.preventDefault();
    if (!producto) return;
    setError('');
    setConfirmacion('');
    setEnviando(true);
    const cantidad = form.cantidad === '' ? NaN : Number(form.cantidad);
    try {
      const { movimiento, stock } = await api.registrarMovimiento({
        sku: producto.sku,
        tipo: form.tipo,
        cantidad: Number.isNaN(cantidad) ? form.cantidad : cantidad,
        fecha: form.fecha || undefined,
      });
      setConfirmacion(
        `Movimiento registrado: ${movimiento.tipo} de ${movimiento.cantidad} unidades el ${movimiento.fecha}. Stock actual: ${stock}.`,
      );
      setProducto((p) => ({ ...p, stock }));
      setProductos((lista) => lista.map((p) => (p.sku === producto.sku ? { ...p, stock } : p)));
      setForm((f) => ({ ...f, cantidad: '' }));
      setHistorial(await api.movimientos(producto.sku));
    } catch (err) {
      // Se conserva lo ingresado para que el usuario pueda corregirlo.
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section>
      <h2>Movimientos</h2>
      <div className="dos-columnas">
        <form className="formulario" onSubmit={registrar} noValidate aria-label="Registrar movimiento">
          <Campo id="producto" etiqueta="Producto (SKU)">
            <select value={producto?.sku ?? sku} onChange={elegirProducto}>
              <option value="">Elige un producto</option>
              {productos.map((p) => (
                <option key={p.id} value={p.sku}>
                  {p.sku} · {p.nombre}
                </option>
              ))}
            </select>
          </Campo>

          {producto && (
            <p className="resumen-producto" aria-live="polite">
              {producto.nombre} ({producto.categoria}) · Stock actual: <strong data-testid="stock-actual">{producto.stock}</strong>
            </p>
          )}

          <fieldset className="radios" disabled={!producto}>
            <legend>Tipo</legend>
            <label>
              <input type="radio" name="tipo" value="entrada" checked={form.tipo === 'entrada'} onChange={cambiar('tipo')} />
              Entrada (carga)
            </label>
            <label>
              <input type="radio" name="tipo" value="salida" checked={form.tipo === 'salida'} onChange={cambiar('tipo')} />
              Salida (descarga)
            </label>
          </fieldset>

          <Campo id="cantidad" etiqueta="Cantidad">
            <input
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={form.cantidad}
              onChange={cambiar('cantidad')}
              disabled={!producto}
            />
          </Campo>

          <Campo id="fecha" etiqueta="Fecha">
            <input type="date" value={form.fecha} max={hoyLocal()} onChange={cambiar('fecha')} disabled={!producto} />
          </Campo>

          <Aviso>{error}</Aviso>
          <Aviso tipo="exito">{confirmacion}</Aviso>

          <button type="submit" disabled={!producto || enviando}>
            Registrar movimiento
          </button>
          <p className="nota">
            Los movimientos no se editan ni se borran. Para corregir un error, registra un movimiento del tipo contrario.
          </p>
        </form>

        <div>
          <h3>Historial{producto ? ` de ${producto.sku}` : ''}</h3>
          {!producto ? (
            <p>Elige un producto para ver sus movimientos.</p>
          ) : historial.length === 0 ? (
            <p>Este producto no tiene movimientos.</p>
          ) : (
            <table aria-label="Historial de movimientos">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th className="numero">Cantidad</th>
                </tr>
              </thead>
              <tbody>
                {historial.map((m) => (
                  <tr key={m.id}>
                    <td>{m.fecha}</td>
                    <td>{m.tipo}</td>
                    <td className="numero">{m.tipo === 'salida' ? `−${m.cantidad}` : `+${m.cantidad}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
