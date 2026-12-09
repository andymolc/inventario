// Dobles en memoria de los puertos, para probar los casos de uso sin base de datos.
import { Producto } from '../../src/domain/producto.js';

export function crearDobles({ productos: iniciales = [], hoy = '2026-12-08' } = {}) {
  const categorias = [
    { id: 1, nombre: 'telas' },
    { id: 2, nombre: 'camisas' },
  ];
  const filas = iniciales.map((p, i) => ({ id: i + 1, categoriaId: 2, nombre: p.sku, stock: 0, stockMinimo: null, ...p }));
  const movimientos = [];
  const conCategoria = (p) => new Producto({ ...p, categoria: categorias.find((c) => c.id === p.categoriaId)?.nombre });
  const buscar = (sku) => filas.find((p) => p.sku.toLowerCase() === sku.toLowerCase());

  const repos = {
    categorias: {
      listar: async () => categorias,
      existe: async (id) => categorias.some((c) => c.id === id),
    },
    productos: {
      listar: async () => filas.map(conCategoria),
      buscarPorSku: async (sku) => (buscar(sku) ? conCategoria(buscar(sku)) : null),
      existeSku: async (sku) => Boolean(buscar(sku)),
      crear: async (datos) => filas.push({ id: filas.length + 1, stock: 0, stockMinimo: null, ...datos }),
      actualizar: async (id, cambios) => {
        const p = filas.find((f) => f.id === id);
        if (cambios.nombre !== undefined) p.nombre = cambios.nombre;
        if (cambios.categoriaId !== undefined) p.categoriaId = cambios.categoriaId;
        if (cambios.stockMinimo !== undefined) p.stockMinimo = cambios.stockMinimo;
      },
      eliminar: async (id) => filas.splice(filas.findIndex((f) => f.id === id), 1),
      bloquearPorSku: async (sku) => (buscar(sku) ? new Producto({ ...buscar(sku) }) : null),
      guardarStock: async (producto) => {
        filas.find((f) => f.id === producto.id).stock = producto.stock;
      },
    },
    movimientos: {
      insertar: async (m) => {
        const fila = { id: movimientos.length + 1, tipo: m.tipo, cantidad: m.cantidad, fecha: m.fecha, creadoEn: 'ahora', productoId: m.productoId };
        movimientos.push({ ...fila, usuarioId: m.usuarioId ?? null });
        const { productoId, ...publico } = fila;
        return publico;
      },
      historial: async (productoId) => movimientos.filter((m) => m.productoId === productoId),
      existeParaProducto: async (productoId) => movimientos.some((m) => m.productoId === productoId),
    },
  };

  // Unidad de trabajo en memoria: revierte el stock si la función lanza.
  const uow = {
    ejecutar: async (fn) => {
      const copia = filas.map((f) => ({ ...f }));
      const n = movimientos.length;
      try {
        return await fn(repos);
      } catch (error) {
        filas.splice(0, filas.length, ...copia);
        movimientos.length = n;
        throw error;
      }
    },
  };

  return { repos, uow, reloj: { hoy: () => hoy }, filas, movimientos };
}

// Validador de entrada trivial: los casos de uso reciben la forma ya validada.
export const sinValidar = (cuerpo) => cuerpo;
