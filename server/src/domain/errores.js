// Errores del dominio. No conocen HTTP: la capa de interfaces los traduce
// por tipo (validación → 400, no autenticado → 401, sin permiso → 403,
// no encontrado → 404, conflicto → 409).

export class ErrorDominio extends Error {
  constructor(codigo, mensaje, detalles) {
    super(mensaje);
    this.name = new.target.name;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

export class ErrorValidacion extends ErrorDominio {}
export class NoEncontrado extends ErrorDominio {}
export class Conflicto extends ErrorDominio {}
export class NoAutenticado extends ErrorDominio {}
export class SinPermiso extends ErrorDominio {}

export const validacion = (mensaje, detalles) => new ErrorValidacion('VALIDACION', mensaje, detalles);
export const invalido = (codigo, mensaje, detalles) => new ErrorValidacion(codigo, mensaje, detalles);
export const noEncontrado = (mensaje) => new NoEncontrado('NO_ENCONTRADO', mensaje);
export const conflicto = (codigo, mensaje, detalles) => new Conflicto(codigo, mensaje, detalles);
export const noAutenticado = (codigo = 'NO_AUTENTICADO', mensaje = 'Inicia sesión para continuar') => new NoAutenticado(codigo, mensaje);
export const sinPermiso = (mensaje = 'No tienes permiso para esta acción') => new SinPermiso('SIN_PERMISO', mensaje);
