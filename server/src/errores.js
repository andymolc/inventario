import { ZodError } from 'zod';

// Error de negocio con estado HTTP y código estable para el cliente.
export class ErrorApi extends Error {
  constructor(status, codigo, mensaje, detalles) {
    super(mensaje);
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

export const noEncontrado = (mensaje) => new ErrorApi(404, 'NO_ENCONTRADO', mensaje);
export const validacion = (mensaje, detalles) => new ErrorApi(400, 'VALIDACION', mensaje, detalles);
export const conflicto = (codigo, mensaje, detalles) => new ErrorApi(409, codigo, mensaje, detalles);

// Traducción de errores de PostgreSQL que pueden aparecer si una carrera
// pasa la validación previa de la API.
const ERRORES_PG = {
  '22003': {
    default: ['VALOR_FUERA_DE_RANGO', 'El stock resultante supera el máximo permitido'],
  },
  '23505': {
    productos_sku_unico: ['SKU_DUPLICADO', 'Ya existe un producto con ese SKU'],
    default: ['CONFLICTO', 'El registro ya existe'],
  },
  '23514': {
    productos_stock_no_negativo: ['STOCK_INSUFICIENTE', 'Stock insuficiente: el stock no puede quedar negativo'],
    default: ['CONFLICTO', 'Los datos no cumplen una restricción de la base'],
  },
  '23503': {
    movimientos_producto_id_fkey: ['PRODUCTO_CON_MOVIMIENTOS', 'No se puede eliminar un producto con movimientos registrados'],
    default: ['CONFLICTO', 'El registro está relacionado con otros datos'],
  },
};

function cuerpoError(codigo, mensaje, detalles) {
  const error = { codigo, mensaje };
  if (detalles !== undefined) error.detalles = detalles;
  return { error };
}

export function detallesZod(error) {
  return error.issues.map((issue) => ({ campo: issue.path.join('.'), mensaje: issue.message }));
}

export function rutaNoEncontrada(req, res) {
  res.status(404).json(cuerpoError('NO_ENCONTRADO', `No existe la ruta ${req.method} ${req.path}`));
}

// eslint-disable-next-line no-unused-vars
export function manejadorErrores(err, req, res, next) {
  if (err instanceof ErrorApi) {
    return res.status(err.status).json(cuerpoError(err.codigo, err.message, err.detalles));
  }
  if (err instanceof ZodError) {
    const detalles = detallesZod(err);
    return res.status(400).json(cuerpoError('VALIDACION', detalles.map((d) => d.mensaje).join('. '), detalles));
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json(cuerpoError('DEMASIADO_GRANDE', 'El cuerpo de la petición es demasiado grande'));
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json(cuerpoError('VALIDACION', 'El cuerpo de la petición no es JSON válido'));
  }
  const pg = ERRORES_PG[err?.code];
  if (pg) {
    const [codigo, mensaje] = pg[err.constraint] ?? pg.default;
    return res.status(409).json(cuerpoError(codigo, mensaje));
  }
  console.error(err);
  return res.status(500).json(cuerpoError('ERROR_INTERNO', 'Error interno del servidor'));
}
