// Raíz de composición: conecta infraestructura → casos de uso → HTTP.
// Es el único lugar (junto con los CLIs) que conoce todas las capas.
import { crearCasosAutenticacion } from './application/autenticacion.js';
import { crearCasosCargas } from './application/cargas.js';
import { crearCatalogo } from './application/catalogo.js';
import { crearCasosDashboard } from './application/dashboard.js';
import { crearCasosMovimientos } from './application/movimientos.js';
import { leerArchivo } from './infrastructure/archivos/leerArchivo.js';
import { pool } from './infrastructure/db/pool.js';
import { crearUnidadDeTrabajo } from './infrastructure/db/unidadDeTrabajo.js';
import { config } from './infrastructure/config.js';
import { hoyNegocio } from './infrastructure/reloj.js';
import { crearRepositorios } from './infrastructure/repositorios/index.js';
import { hasherArgon2 } from './infrastructure/seguridad/hasherArgon2.js';
import { tokens } from './infrastructure/seguridad/tokens.js';
import { crearAppHttp } from './interfaces/http/crearApp.js';

// reemplazos: dependencias opcionales para tests (por ejemplo, otro reloj u
// `opciones` del borde HTTP: cookieSegura y limiteLogin).
export function createApp(reemplazos = {}) {
  const repos = crearRepositorios(pool);
  const deps = {
    ...repos,
    uow: crearUnidadDeTrabajo(pool),
    reloj: { hoy: () => hoyNegocio(), ahora: () => new Date() },
    lector: { leer: leerArchivo },
    hasher: hasherArgon2,
    tokens,
    ...reemplazos,
  };

  const casos = {
    autenticacion: crearCasosAutenticacion(deps),
    catalogo: crearCatalogo(deps),
    movimientos: crearCasosMovimientos(deps),
    cargas: crearCasosCargas(deps),
    dashboard: crearCasosDashboard(deps),
  };
  const opciones = { cookieSegura: config.cookieSegura, ...reemplazos.opciones };
  const app = crearAppHttp({ casos, reloj: deps.reloj, opciones });
  // Para el aviso de arranque de index.js (sin usuarios no se puede entrar).
  app.locals.hayUsuarios = () => casos.autenticacion.hayUsuarios();
  return app;
}
