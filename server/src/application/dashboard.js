// Casos de uso del dashboard: consultas sobre el stock y los movimientos.

/**
 * @param {{ dashboard: import('./puertos.js').ConsultasDashboard, reloj: import('./puertos.js').Reloj }} deps
 */
export function crearCasosDashboard({ dashboard, reloj }) {
  return {
    async unidadesPorCategoria() {
      const categorias = await dashboard.unidadesPorCategoria();
      return { categorias, total: categorias.reduce((suma, c) => suma + c.unidades, 0) };
    },

    async altaRotacion(dias) {
      const hoy = reloj.hoy();
      return { dias, hasta: hoy, productos: await dashboard.rotacion({ hoy, dias }) };
    },

    async estancados(dias) {
      const hoy = reloj.hoy();
      return { dias, hasta: hoy, productos: await dashboard.estancados({ hoy, dias }) };
    },
  };
}
