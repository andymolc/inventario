import { crearRepositorioCategorias } from './categorias.js';
import { crearRepositorioDashboard } from './dashboard.js';
import { crearRepositorioMovimientos } from './movimientos.js';
import { crearRepositorioProductos } from './productos.js';
import { crearRepositorioSesiones } from './sesiones.js';
import { crearRepositorioUsuarios } from './usuarios.js';

// Repositorios ligados a db: el pool (lecturas sueltas) o el cliente de una transacción.
export function crearRepositorios(db) {
  return {
    categorias: crearRepositorioCategorias(db),
    productos: crearRepositorioProductos(db),
    movimientos: crearRepositorioMovimientos(db),
    dashboard: crearRepositorioDashboard(db),
    usuarios: crearRepositorioUsuarios(db),
    sesiones: crearRepositorioSesiones(db),
  };
}
