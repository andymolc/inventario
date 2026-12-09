import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api/index.js';
import Aviso from '../../compartido/Aviso.jsx';
import CampoDias, { diasValidos } from './CampoDias.jsx';
import GraficoBarras from './GraficoBarras.jsx';
import { formatoNumero } from '../../compartido/formato.js';

const POR_DEFECTO = { rotacion: 30, estancados: 60 };

function useDatos(cargar, dependencia) {
  const [estado, setEstado] = useState({ datos: null, error: '' });
  useEffect(() => {
    let vigente = true;
    setEstado((e) => ({ ...e, error: '' }));
    cargar().then(
      (datos) => vigente && setEstado({ datos, error: '' }),
      (e) => vigente && setEstado({ datos: null, error: e.message }),
    );
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dependencia]);
  return estado;
}

const enlaceProducto = (sku) => `/movimientos?sku=${encodeURIComponent(sku)}`;

export default function Dashboard() {
  const [params, setParams] = useSearchParams();
  const rotacion = diasValidos(params.get('rotacion') ?? '') ?? POR_DEFECTO.rotacion;
  const estancados = diasValidos(params.get('estancados') ?? '') ?? POR_DEFECTO.estancados;

  const categorias = useDatos(() => api.dashboardCategorias(), 'fijo');
  const top = useDatos(() => api.dashboardRotacion(rotacion), rotacion);
  const quietos = useDatos(() => api.dashboardEstancados(estancados), estancados);
  const reabastecer = useDatos(() => api.dashboardReabastecer(), 'fijo');

  function cambiarDias(clave, valor) {
    setParams(
      (actuales) => {
        const nuevos = new URLSearchParams(actuales);
        nuevos.set(clave, String(valor));
        return nuevos;
      },
      { replace: true },
    );
  }

  const datosCategorias = categorias.datos?.categorias ?? [];

  return (
    <section className="dashboard">
      <h2>Dashboard</h2>
      <Aviso>{categorias.error}</Aviso>

      {categorias.datos && (
        <>
          <div className="cifra-principal">
            <span className="cifra-etiqueta">Total de unidades en stock</span>
            <span className="cifra-valor" data-testid="total-general">
              {formatoNumero(categorias.datos.total)}
            </span>
          </div>
          <ul className="tarjetas" aria-label="Unidades por categoría">
            {datosCategorias.map((c) => (
              <li key={c.id} className="tarjeta">
                <span className="tarjeta-etiqueta">{c.nombre}</span>
                <span className="tarjeta-valor">{formatoNumero(c.unidades)}</span>
              </li>
            ))}
          </ul>
          <GraficoBarras
            titulo="Unidades en stock por categoría"
            datos={datosCategorias.map((c) => ({ etiqueta: c.nombre, valor: c.unidades }))}
          />
        </>
      )}

      <section className="tarjeta-reabastecer" aria-labelledby="titulo-reabastecer">
        <div className="barra">
          <h3 id="titulo-reabastecer">Por reabastecer</h3>
          {reabastecer.datos && (
            <span className="cifra-reabastecer" data-testid="total-reabastecer">
              {formatoNumero(reabastecer.datos.total)}{' '}
              {reabastecer.datos.total === 1 ? 'producto' : 'productos'}
            </span>
          )}
        </div>
        <p className="nota">Productos con stock en o por debajo de su mínimo, de más a menos urgente.</p>
        <Aviso>{reabastecer.error}</Aviso>
        {reabastecer.datos &&
          (reabastecer.datos.productos.length === 0 ? (
            <p>No hay productos por reabastecer.</p>
          ) : (
            <div className="tabla-contenedor">
              <table aria-labelledby="titulo-reabastecer">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th className="numero">Stock</th>
                    <th className="numero">Mínimo</th>
                    <th className="numero">Faltan</th>
                  </tr>
                </thead>
                <tbody>
                  {reabastecer.datos.productos.map((p) => (
                    <tr key={p.sku}>
                      <td>
                        <Link to={enlaceProducto(p.sku)}>{p.sku}</Link>
                        <br />
                        <small>
                          {p.nombre} · {p.categoria}
                        </small>
                      </td>
                      <td className="numero">{formatoNumero(p.stock)}</td>
                      <td className="numero">{formatoNumero(p.stockMinimo)}</td>
                      <td className="numero">{formatoNumero(p.faltantes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      </section>

      <div className="dos-columnas-iguales">
        <section aria-labelledby="titulo-rotacion">
          <div className="barra">
            <h3 id="titulo-rotacion">Alta rotación</h3>
            <CampoDias id="dias-rotacion" etiqueta="Días" valor={rotacion} onCambio={(n) => cambiarDias('rotacion', n)} />
          </div>
          <p className="nota">Los 10 productos con más unidades de salida en los últimos {rotacion} días.</p>
          <Aviso>{top.error}</Aviso>
          {top.datos &&
            (top.datos.productos.length === 0 ? (
              <p>No hubo salidas en este período.</p>
            ) : (
              <div className="tabla-contenedor">
                <table aria-labelledby="titulo-rotacion">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Producto</th>
                      <th className="numero">Salidas</th>
                      <th className="numero">Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {top.datos.productos.map((p, i) => (
                      <tr key={p.sku}>
                        <td>{i + 1}</td>
                        <td>
                          <Link to={enlaceProducto(p.sku)}>{p.sku}</Link>
                          <br />
                          <small>
                            {p.nombre} · {p.categoria}
                          </small>
                        </td>
                        <td className="numero">{formatoNumero(p.unidades)}</td>
                        <td className="numero">{formatoNumero(p.stock)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
        </section>

        <section aria-labelledby="titulo-estancados">
          <div className="barra">
            <h3 id="titulo-estancados">Estancados (candidatos a oferta)</h3>
            <CampoDias
              id="dias-estancados"
              etiqueta="Días"
              valor={estancados}
              onCambio={(n) => cambiarDias('estancados', n)}
            />
          </div>
          <p className="nota">Productos con stock y sin salidas en los últimos {estancados} días o más.</p>
          <Aviso>{quietos.error}</Aviso>
          {quietos.datos &&
            (quietos.datos.productos.length === 0 ? (
              <p>No hay productos estancados.</p>
            ) : (
              <div className="tabla-contenedor">
                <table aria-labelledby="titulo-estancados">
                  <thead>
                    <tr>
                      <th>Producto</th>
                      <th className="numero">Stock</th>
                      <th>Última salida</th>
                      <th className="numero">Días</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quietos.datos.productos.map((p) => (
                      <tr key={p.sku}>
                        <td>
                          <Link to={enlaceProducto(p.sku)}>{p.sku}</Link>
                          <br />
                          <small>
                            {p.nombre} · {p.categoria}
                          </small>
                        </td>
                        <td className="numero">{formatoNumero(p.stock)}</td>
                        <td>{p.ultimaSalida ?? 'sin salidas'}</td>
                        <td className="numero">{formatoNumero(p.dias)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
        </section>
      </div>
    </section>
  );
}
