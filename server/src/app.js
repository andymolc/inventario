// Raíz de composición: conecta infraestructura → casos de uso → HTTP.
// Es el único lugar (junto con los CLIs) que conoce todas las capas.
import { crearCasosCargas } from './application/cargas.js';
import { crearCatalogo } from './application/catalogo.js';
import { crearCasosDashboard } from './application/dashboard.js';
import { crearCasosMovimientos } from './application/movimientos.js';
import { leerArchivo } from './infrastructure/archivos/leerArchivo.js';
import { pool } from './infrastructure/db/pool.js';
import { crearUnidadDeTrabajo } from './infrastructure/db/unidadDeTrabajo.js';
import { hoyNegocio } from './infrastructure/reloj.js';
import { crearRepositorios } from './infrastructure/repositorios/index.js';
import { crearAppHttp } from './interfaces/http/crearApp.js';

// reemplazos: dependencias opcionales para tests (por ejemplo, otro reloj).
export function createApp(reemplazos = {}) {
  const repos = crearRepositorios(pool);
  const deps = {
    ...repos,
    uow: crearUnidadDeTrabajo(pool),
    reloj: { hoy: () => hoyNegocio() },
    lector: { leer: leerArchivo },
    ...reemplazos,
  };

  const casos = {
    catalogo: crearCatalogo(deps),
    movimientos: crearCasosMovimientos(deps),
    cargas: crearCasosCargas(deps),
    dashboard: crearCasosDashboard(deps),
  };
  return crearAppHttp({ casos, reloj: deps.reloj });
}
