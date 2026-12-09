import { useState } from 'react';
import { formatoNumero } from '../../compartido/formato.js';

// Gráfico de barras horizontales de una sola serie (sin leyenda).
// Barras de 20px, extremo de datos redondeado (4px) y cuadrado en la línea base,
// valor escrito al final de cada barra y tooltip al pasar el mouse o enfocar.
const ANCHO = 560;
const ETIQUETAS = 104;
const MARGEN_VALOR = 64;
const BANDA = 36;
const GROSOR = 20;
const RADIO = 4;

function rutaBarra(x, y, ancho, alto) {
  const r = Math.min(RADIO, ancho);
  return `M${x},${y} H${x + ancho - r} Q${x + ancho},${y} ${x + ancho},${y + r} V${y + alto - r} Q${x + ancho},${y + alto} ${x + ancho - r},${y + alto} H${x} Z`;
}

export default function GraficoBarras({ titulo, datos, unidad = 'unidades' }) {
  const [activa, setActiva] = useState(null);
  const maximo = Math.max(...datos.map((d) => d.valor), 0);
  const alto = datos.length * BANDA + 8;
  const anchoUtil = ANCHO - ETIQUETAS - MARGEN_VALOR;
  const resumen = datos.map((d) => `${d.etiqueta}: ${formatoNumero(d.valor)}`).join(', ');

  if (maximo === 0) {
    return (
      <figure className="grafico">
        <figcaption>{titulo}</figcaption>
        <p className="grafico-vacio">No hay unidades en stock.</p>
      </figure>
    );
  }

  return (
    <figure className="grafico">
      <figcaption id="grafico-titulo">{titulo}</figcaption>
      <div className="grafico-lienzo">
        <svg viewBox={`0 0 ${ANCHO} ${alto}`} role="group" aria-labelledby="grafico-titulo" aria-describedby="grafico-resumen">
          <desc id="grafico-resumen">{`${unidad} por categoría: ${resumen}`}</desc>
          <line className="grafico-base" x1={ETIQUETAS} x2={ETIQUETAS} y1={0} y2={alto} />
          {datos.map((d, i) => {
            const y = i * BANDA + (BANDA - GROSOR) / 2 + 4;
            const ancho = (d.valor / maximo) * anchoUtil;
            const centro = y + GROSOR / 2;
            return (
              <g
                key={d.etiqueta}
                className={`grafico-barra${activa === i ? ' activa' : ''}`}
                role="img"
                aria-label={`${d.etiqueta}: ${formatoNumero(d.valor)} ${unidad}`}
                tabIndex={0}
                onPointerEnter={() => setActiva(i)}
                onPointerLeave={() => setActiva(null)}
                onFocus={() => setActiva(i)}
                onBlur={() => setActiva(null)}
                data-testid="barra"
              >
                {/* Zona de interacción: toda la banda, más grande que la barra. */}
                <rect className="grafico-zona" x={0} y={i * BANDA + 4} width={ANCHO} height={BANDA} />
                <text className="grafico-etiqueta" x={ETIQUETAS - 8} y={centro} textAnchor="end" dominantBaseline="middle">
                  {d.etiqueta}
                </text>
                {ancho > 0 && <path className="grafico-marca" d={rutaBarra(ETIQUETAS, y, ancho, GROSOR)} />}
                <text className="grafico-valor" x={ETIQUETAS + ancho + 6} y={centro} dominantBaseline="middle">
                  {formatoNumero(d.valor)}
                </text>
              </g>
            );
          })}
        </svg>
        {activa !== null && (
          <div
            className="grafico-tooltip"
            role="tooltip"
            style={{ top: `${((activa * BANDA + 4) / alto) * 100}%`, left: `${((ETIQUETAS + 12) / ANCHO) * 100}%` }}
          >
            <strong>{formatoNumero(datos[activa].valor)}</strong> <span>{unidad} · {datos[activa].etiqueta}</span>
          </div>
        )}
      </div>
    </figure>
  );
}
