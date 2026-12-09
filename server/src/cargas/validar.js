// Validación de una carga masiva, compartida por la vista previa y la aplicación.

const MAX_ENTERO = 2_147_483_647;

// Devuelve la cantidad como entero positivo, o null si no es válida.
export function cantidadValida(valor) {
  let numero;
  if (typeof valor === 'number') numero = valor;
  else if (typeof valor === 'string' && /^\d+$/.test(valor.trim())) numero = Number(valor.trim());
  else return null;
  return Number.isInteger(numero) && numero > 0 && numero <= MAX_ENTERO ? numero : null;
}

const error = (codigo, mensaje, extra = {}) => ({ codigo, mensaje, ...extra });

/**
 * Valida las filas de una carga contra los productos de la base.
 * - db: pool o cliente de una transacción.
 * - bloquear: si es true, bloquea los productos (FOR UPDATE) en orden por id.
 * Devuelve { filas, resumen, grupos }, donde grupos tiene un elemento por SKU
 * con { productoId, sku, total } para registrar un movimiento por SKU.
 */
export async function validarCarga(db, { tipo, filas, bloquear = false }) {
  const resultado = filas.map((f) => ({
    fila: f.fila,
    sku: typeof f.sku === 'string' ? f.sku.trim() : String(f.sku ?? '').trim(),
    cantidad: f.cantidad,
    errores: [],
    avisos: [],
  }));

  // 1. Validaciones que no necesitan la base, y agrupación por SKU.
  const grupos = new Map();
  for (const fila of resultado) {
    const cantidad = cantidadValida(fila.cantidad);
    if (cantidad === null) {
      fila.errores.push(error('CANTIDAD_INVALIDA', 'La cantidad debe ser un número entero mayor que 0'));
    } else {
      fila.cantidad = cantidad;
    }
    if (fila.sku === '') {
      fila.errores.push(error('SKU_VACIO', 'El SKU está vacío'));
      continue;
    }
    const clave = fila.sku.toLowerCase();
    if (!grupos.has(clave)) grupos.set(clave, { filas: [], total: 0 });
    const grupo = grupos.get(clave);
    grupo.filas.push(fila);
    if (cantidad !== null) grupo.total += cantidad;
  }

  // 2. Productos de todos los SKUs, en una sola consulta.
  const claves = [...grupos.keys()];
  const productos = new Map();
  if (claves.length > 0) {
    const { rows } = await db.query(
      `SELECT id, sku, nombre, stock FROM productos WHERE lower(sku) = ANY($1::text[])
       ORDER BY id ${bloquear ? 'FOR UPDATE' : ''}`,
      [claves],
    );
    for (const p of rows) productos.set(p.sku.toLowerCase(), p);
  }

  // 3. Validaciones por SKU: existencia, repetidos y stock.
  const gruposValidos = [];
  for (const [clave, grupo] of grupos) {
    const producto = productos.get(clave);
    const repetido = grupo.filas.length > 1;
    if (repetido) {
      const numeros = grupo.filas.map((f) => f.fila);
      const aviso = error(
        'SKU_REPETIDO',
        `SKU repetido en las filas ${numeros.join(', ')}: se suman ${grupo.total} unidades en un solo movimiento`,
        { filas: numeros, total: grupo.total },
      );
      for (const f of grupo.filas) f.avisos.push(aviso);
    }

    if (!producto) {
      for (const f of grupo.filas) f.errores.push(error('SKU_INEXISTENTE', 'SKU inexistente'));
      continue;
    }

    const delta = tipo === 'salida' ? -grupo.total : grupo.total;
    const resultante = producto.stock + delta;
    let errorStock = null;
    if (resultante < 0) {
      errorStock = error(
        'STOCK_INSUFICIENTE',
        repetido
          ? `Stock insuficiente: el total del SKU es ${grupo.total} y hay ${producto.stock} disponibles`
          : `Stock insuficiente: hay ${producto.stock} disponibles`,
        { disponible: producto.stock, total: grupo.total },
      );
    } else if (resultante > MAX_ENTERO) {
      errorStock = error('STOCK_FUERA_DE_RANGO', 'El stock resultante supera el máximo permitido');
    }

    for (const f of grupo.filas) {
      f.producto = { sku: producto.sku, nombre: producto.nombre };
      f.stockActual = producto.stock;
      if (errorStock) {
        if (typeof f.cantidad === 'number') f.errores.push(errorStock);
      } else {
        f.stockResultante = resultante;
      }
    }
    if (!errorStock && grupo.filas.every((f) => f.errores.length === 0)) {
      gruposValidos.push({ productoId: producto.id, sku: producto.sku, total: grupo.total, delta });
    }
  }

  const validas = resultado.filter((f) => f.errores.length === 0);
  return {
    filas: resultado,
    resumen: {
      validas: validas.length,
      conErrores: resultado.length - validas.length,
      unidades: validas.reduce((suma, f) => suma + f.cantidad, 0),
      movimientos: gruposValidos.length,
    },
    grupos: gruposValidos,
  };
}
