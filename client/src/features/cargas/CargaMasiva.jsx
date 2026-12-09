import { useState } from 'react';
import { api, URL_PLANTILLA } from '../../api/index.js';
import Aviso from '../../compartido/Aviso.jsx';
import Campo from '../../compartido/Campo.jsx';
import { formatoNumero } from '../../compartido/formato.js';
import { hoyLocal } from '../../compartido/fechas.js';

const NOMBRE_TIPO = { entrada: 'Carga (entrada)', salida: 'Descarga (salida)' };

// Texto de la columna Mínimo de la vista previa: "5 → 8" si la fila lo cambia.
function textoMinimo(f) {
  if (f.stockMinimoActual === undefined) return f.stockMinimo === '' ? '—' : String(f.stockMinimo);
  const actual = f.stockMinimoActual ?? '—';
  if (f.stockMinimoNuevo === f.stockMinimoActual) return String(actual);
  return `${actual} → ${f.stockMinimoNuevo}`;
}

export default function CargaMasiva() {
  const [tipo, setTipo] = useState('entrada');
  const [fecha, setFecha] = useState(hoyLocal);
  const [archivo, setArchivo] = useState(null);
  const [claveArchivo, setClaveArchivo] = useState(0);
  const [vista, setVista] = useState(null);
  const [error, setError] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [ocupado, setOcupado] = useState(false);

  // Cambiar el tipo, la fecha o el archivo invalida la vista previa.
  const invalidar = () => {
    setVista(null);
    setError('');
    setConfirmacion('');
  };

  async function verVistaPrevia(e) {
    e.preventDefault();
    invalidar();
    if (!archivo) {
      setError('Elige un archivo CSV o Excel (.xlsx)');
      return;
    }
    const datos = new FormData();
    datos.append('tipo', tipo);
    datos.append('fecha', fecha);
    datos.append('archivo', archivo);
    setOcupado(true);
    try {
      setVista(await api.vistaPreviaCarga(datos));
    } catch (err) {
      setError(err.message);
    } finally {
      setOcupado(false);
    }
  }

  async function aplicar() {
    setError('');
    setOcupado(true);
    try {
      const r = await api.aplicarCarga({
        tipo: vista.tipo,
        fecha: vista.fecha,
        // El stock mínimo solo viaja si el archivo tenía esa columna.
        filas: vista.filas.map(({ fila, sku, cantidad, ...resto }) =>
          'stockMinimo' in resto ? { fila, sku, cantidad, stockMinimo: resto.stockMinimo } : { fila, sku, cantidad },
        ),
      });
      setConfirmacion(
        `Carga aplicada: ${formatoNumero(r.registrados)} movimientos de ${r.tipo === 'entrada' ? 'entrada' : 'salida'} registrados con fecha ${r.fecha}.`,
      );
      setVista(null);
      setArchivo(null);
      setClaveArchivo((k) => k + 1);
    } catch (err) {
      setError(err.message);
      if (err.codigo === 'CARGA_CON_ERRORES' && err.detalles?.filas) {
        setVista((v) => ({ ...v, filas: err.detalles.filas, resumen: err.detalles.resumen }));
      }
    } finally {
      setOcupado(false);
    }
  }

  const conErrores = vista ? vista.resumen.conErrores > 0 : false;
  const conMinimo = vista ? vista.filas.some((f) => 'stockMinimo' in f) : false;

  return (
    <section>
      <div className="barra">
        <h2>Carga masiva</h2>
        <a className="boton boton-secundario" href={URL_PLANTILLA} download="plantilla-carga.csv">
          Descargar plantilla
        </a>
      </div>
      <p className="nota">
        Sube un archivo CSV o Excel (.xlsx) con las columnas <code>sku</code> y <code>cantidad</code>, de hasta 2 MB y 5000
        filas. Si un SKU aparece varias veces, sus cantidades se suman en un solo movimiento.
      </p>
      <p className="nota">
        Opcional: agrega una columna <code>stock_minimo</code> para fijar el stock mínimo de cada producto al aplicar la
        carga. Una celda vacía no cambia el mínimo. Si un SKU se repite, todas sus filas deben indicar el mismo mínimo.
      </p>

      <form className="formulario formulario-ancho" onSubmit={verVistaPrevia} noValidate aria-label="Carga masiva">
        <fieldset className="radios">
          <legend>Tipo</legend>
          {Object.entries(NOMBRE_TIPO).map(([valor, nombre]) => (
            <label key={valor}>
              <input
                type="radio"
                name="tipo"
                value={valor}
                checked={tipo === valor}
                onChange={() => {
                  setTipo(valor);
                  invalidar();
                }}
              />
              {nombre}
            </label>
          ))}
        </fieldset>
        <Campo id="fecha-carga" etiqueta="Fecha de los movimientos">
          <input
            type="date"
            value={fecha}
            max={hoyLocal()}
            onChange={(e) => {
              setFecha(e.target.value);
              invalidar();
            }}
          />
        </Campo>
        <Campo id="archivo-carga" etiqueta="Archivo">
          <input
            key={claveArchivo}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => {
              setArchivo(e.target.files?.[0] ?? null);
              invalidar();
            }}
          />
        </Campo>
        <div className="botones">
          <button type="submit" disabled={ocupado}>
            Vista previa
          </button>
        </div>
      </form>

      <Aviso>{error}</Aviso>
      <Aviso tipo="exito">{confirmacion}</Aviso>

      {vista && (
        <section className="vista-previa" aria-labelledby="titulo-vista">
          <h3 id="titulo-vista">
            Vista previa: {NOMBRE_TIPO[vista.tipo]} con fecha {vista.fecha}
          </h3>
          <p className="resumen-carga" data-testid="resumen">
            <strong>{formatoNumero(vista.resumen.validas)}</strong> filas válidas ·{' '}
            <strong>{formatoNumero(vista.resumen.conErrores)}</strong> con errores ·{' '}
            <strong>{formatoNumero(vista.resumen.unidades)}</strong> unidades ·{' '}
            <strong>{formatoNumero(vista.resumen.movimientos)}</strong> movimientos a registrar
          </p>
          {conErrores && (
            <p className="aviso aviso-error">
              No se puede aplicar: corrige los errores en el archivo y vuelve a subirlo. No se aplicará ninguna fila.
            </p>
          )}
          <div className="tabla-contenedor">
            <table aria-label="Filas del archivo">
              <thead>
                <tr>
                  <th className="numero">Fila</th>
                  <th>SKU</th>
                  <th className="numero">Cantidad</th>
                  <th>Producto</th>
                  <th className="numero">Stock actual</th>
                  <th className="numero">Stock resultante</th>
                  {conMinimo && <th className="numero">Mínimo</th>}
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {vista.filas.map((f) => (
                  <tr
                    key={f.fila}
                    className={f.errores.length > 0 ? 'fila-error' : f.avisos?.length > 0 ? 'fila-aviso' : undefined}
                  >
                    <td className="numero">{f.fila}</td>
                    <td>{f.sku || <em>(vacío)</em>}</td>
                    <td className="numero">{String(f.cantidad)}</td>
                    <td>{f.producto?.nombre ?? '—'}</td>
                    <td className="numero">{f.stockActual ?? '—'}</td>
                    <td className="numero">{f.stockResultante ?? '—'}</td>
                    {conMinimo && <td className="numero">{'stockMinimo' in f ? textoMinimo(f) : '—'}</td>}
                    <td>
                      {f.errores.length === 0 && (!f.avisos || f.avisos.length === 0) && 'OK'}
                      <ul className="mensajes">
                        {f.errores.map((e) => (
                          <li key={e.codigo} className="mensaje-error">
                            Error: {e.mensaje}
                          </li>
                        ))}
                        {(f.avisos ?? []).map((a) => (
                          <li key={a.codigo} className="mensaje-aviso">
                            Aviso: {a.mensaje}
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="botones">
            <button type="button" onClick={aplicar} disabled={conErrores || ocupado}>
              Aplicar carga
            </button>
          </div>
        </section>
      )}
    </section>
  );
}
