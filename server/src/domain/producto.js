// Entidad Producto y reglas del SKU.
import { conflicto, invalido } from './errores.js';
import { cantidadValida, delta, MAX_ENTERO } from './movimiento.js';
import { normalizarStockMinimo, porReabastecer } from './reabastecimiento.js';

export const normalizarSku = (sku) => String(sku ?? '').trim();
export const normalizarNombre = (nombre) => String(nombre ?? '').trim();

// El SKU es único sin distinguir mayúsculas.
export const claveSku = (sku) => normalizarSku(sku).toLowerCase();
export const mismoSku = (a, b) => claveSku(a) === claveSku(b);

export class Producto {
  constructor({ id, sku, nombre, categoriaId, categoria, stock = 0, stockMinimo = null }) {
    this.id = id;
    this.sku = sku;
    this.nombre = nombre;
    this.categoriaId = categoriaId;
    this.categoria = categoria;
    this.stock = stock;
    this.stockMinimo = stockMinimo;
  }

  // Datos de un producto nuevo: SKU y nombre obligatorios, stock inicial 0 y mínimo opcional.
  static nuevo({ sku, nombre, categoriaId, stockMinimo = null }) {
    const datos = {
      sku: normalizarSku(sku),
      nombre: normalizarNombre(nombre),
      categoriaId,
      stock: 0,
      stockMinimo: normalizarStockMinimo(stockMinimo),
    };
    if (datos.sku === '') throw invalido('VALIDACION', 'El SKU no puede estar vacío');
    if (datos.nombre === '') throw invalido('VALIDACION', 'El nombre no puede estar vacío');
    return new Producto(datos);
  }

  // Está por reabastecer si tiene mínimo y su stock está en o por debajo de él.
  get porReabastecer() {
    return porReabastecer(this);
  }

  // Fija o quita (null) el stock mínimo. No cambia el stock.
  fijarStockMinimo(valor) {
    this.stockMinimo = normalizarStockMinimo(valor);
    return this.stockMinimo;
  }

  // La API devuelve también si el producto está por reabastecer.
  toJSON() {
    return { ...this, porReabastecer: this.porReabastecer };
  }

  // Aplica un movimiento al stock. El stock nunca queda negativo.
  aplicarMovimiento(tipo, cantidad) {
    if (cantidadValida(cantidad) === null || typeof cantidad !== 'number') {
      throw invalido('VALIDACION', 'La cantidad debe ser un número entero mayor que 0');
    }
    const nuevo = this.stock + delta(tipo, cantidad);
    if (nuevo < 0) {
      throw conflicto(
        'STOCK_INSUFICIENTE',
        `Stock insuficiente: hay ${this.stock} disponibles y se pidió una salida de ${cantidad}`,
        { disponible: this.stock },
      );
    }
    if (nuevo > MAX_ENTERO) {
      throw conflicto('VALOR_FUERA_DE_RANGO', 'El stock resultante supera el máximo permitido');
    }
    this.stock = nuevo;
    return nuevo;
  }
}
