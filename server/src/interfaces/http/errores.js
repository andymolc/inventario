// Traducción de errores a respuestas HTTP: { error: { codigo, mensaje, detalles? } }.
import multer from 'multer';
import { ZodError } from 'zod';
import { Conflicto, ErrorDominio, NoAutenticado, NoEncontrado, SinPermiso } from '../../domain/errores.js';

// Error propio del borde HTTP, con estado explícito (por ejemplo, un archivo
// rechazado por multer). Las reglas del negocio lanzan errores del dominio.
export class ErrorApi extends Error {
  constructor(status, codigo, mensaje, detalles) {
    super(mensaje);
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

// Estado HTTP de un error del dominio, según su tipo.
export function estadoDe(error) {
  if (error instanceof NoAutenticado) return 401;
  if (error instanceof SinPermiso) return 403;
  if (error instanceof NoEncontrado) return 404;
  if (error instanceof Conflicto) return 409;
  return 400;
}

// Red de seguridad: errores de PostgreSQL que pueden aparecer si una carrera
// pasa la validación previa. Se reconocen por su código (texto), sin importar pg.
const ERRORES_PG = {
  '22003': {
    default: ['VALOR_FUERA_DE_RANGO', 'El stock resultante supera el máximo permitido'],
  },
  '23505': {
    productos_sku_unico: ['SKU_DUPLICADO', 'Ya existe un producto con ese SKU'],
    usuarios_nombre_unico: ['USUARIO_EXISTENTE', 'Ya existe un usuario con ese nombre'],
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

// Traduce los errores de multer (por ejemplo, archivo demasiado grande).
// eslint-disable-next-line no-unused-vars
export function erroresSubida(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new ErrorApi(400, 'ARCHIVO_DEMASIADO_GRANDE', 'El archivo supera el máximo de 2 MB'));
    }
    if (['LIMIT_FIELD_VALUE', 'LIMIT_FIELD_COUNT', 'LIMIT_FIELD_KEY', 'LIMIT_PART_COUNT'].includes(err.code)) {
      return next(new ErrorApi(400, 'ARCHIVO_INVALIDO', 'El formulario de la carga no es válido'));
    }
    return next(new ErrorApi(400, 'ARCHIVO_INVALIDO', 'Solo se puede subir un archivo, en el campo "archivo"'));
  }
  return next(err);
}

// eslint-disable-next-line no-unused-vars
export function manejadorErrores(err, req, res, next) {
  if (err instanceof ErrorDominio) {
    return res.status(estadoDe(err)).json(cuerpoError(err.codigo, err.message, err.detalles));
  }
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
  // Otros errores de la petición (por ejemplo, un charset no soportado): sin detalles.
  if (err?.expose && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json(cuerpoError('PETICION_INVALIDA', 'La petición no es válida'));
  }
  const pg = ERRORES_PG[err?.code];
  if (pg) {
    const [codigo, mensaje] = pg[err.constraint] ?? pg.default;
    return res.status(409).json(cuerpoError(codigo, mensaje));
  }
  console.error(err);
  return res.status(500).json(cuerpoError('ERROR_INTERNO', 'Error interno del servidor'));
}
