// Roles, permisos y reglas de cuentas: sin base de datos.
import { describe, expect, it } from 'vitest';
import { NoAutenticado, noAutenticado, SinPermiso, sinPermiso } from '../../src/domain/errores.js';
import { PERMISOS, permisosDe, puede, ROLES } from '../../src/domain/permisos.js';
import { claveNombre, normalizarNombre, validarContrasena, validarNombre, validarRol } from '../../src/domain/usuario.js';

const P = PERMISOS;

describe('permisos por rol', () => {
  it('hay dos roles', () => {
    expect(ROLES).toEqual(['admin', 'operador']);
  });

  it.each([
    [P.CATALOGO_VER, true, true],
    [P.PRODUCTOS_EDITAR, true, false],
    [P.MOVIMIENTOS_REGISTRAR, true, true],
    [P.DASHBOARD_VER, true, true],
    [P.CARGAS_USAR, true, false],
  ])('%s: admin %s, operador %s', (permiso, admin, operador) => {
    expect(puede('admin', permiso)).toBe(admin);
    expect(puede('operador', permiso)).toBe(operador);
  });

  it('el admin tiene todos los permisos', () => {
    expect(permisosDe('admin').sort()).toEqual(Object.values(P).sort());
  });

  it('el operador solo consulta, registra movimientos y ve el dashboard', () => {
    expect(permisosDe('operador')).toEqual([P.CATALOGO_VER, P.MOVIMIENTOS_REGISTRAR, P.DASHBOARD_VER]);
  });

  it('un rol desconocido no puede nada', () => {
    expect(permisosDe('otro')).toEqual([]);
    expect(puede('otro', P.CATALOGO_VER)).toBe(false);
    expect(puede(undefined, P.CATALOGO_VER)).toBe(false);
  });

  it('permisosDe devuelve una copia', () => {
    permisosDe('operador').push(P.CARGAS_USAR);
    expect(puede('operador', P.CARGAS_USAR)).toBe(false);
  });
});

describe('errores de acceso', () => {
  it('NoAutenticado y SinPermiso con sus códigos', () => {
    expect(noAutenticado()).toBeInstanceOf(NoAutenticado);
    expect(noAutenticado()).toMatchObject({ codigo: 'NO_AUTENTICADO', message: 'Inicia sesión para continuar' });
    expect(noAutenticado('CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos').codigo).toBe('CREDENCIALES_INVALIDAS');
    expect(sinPermiso()).toBeInstanceOf(SinPermiso);
    expect(sinPermiso()).toMatchObject({ codigo: 'SIN_PERMISO', message: 'No tienes permiso para esta acción' });
  });
});

describe('cuentas', () => {
  it('normaliza el nombre y compara sin mayúsculas', () => {
    expect(normalizarNombre('  Ana ')).toBe('Ana');
    expect(claveNombre(' ANA')).toBe(claveNombre('ana'));
  });

  it.each(['ana', 'luis.perez', 'op_1', 'José-2'])('nombre válido: %s', (nombre) => {
    expect(validarNombre(` ${nombre} `)).toBe(nombre);
  });

  it.each(['', 'ab', 'con espacio', 'a'.repeat(51), 'x;drop'])('nombre inválido: %j', (nombre) => {
    expect(() => validarNombre(nombre)).toThrow(/El usuario debe tener/);
  });

  it('contraseña de menos de 10 caracteres', () => {
    expect(() => validarContrasena('corta123', 'ana')).toThrow('La contraseña debe tener al menos 10 caracteres');
    expect(() => validarContrasena(undefined, 'ana')).toThrow('al menos 10');
  });

  it('contraseña igual al usuario, sin distinguir mayúsculas', () => {
    expect(() => validarContrasena('Admin12345', 'admin12345')).toThrow('La contraseña no puede ser igual al usuario');
  });

  it('contraseña demasiado larga', () => {
    expect(() => validarContrasena('x'.repeat(257), 'ana')).toThrow('más de 256');
  });

  it('contraseña válida', () => {
    expect(() => validarContrasena('una-clave-larga', 'ana')).not.toThrow();
    expect(() => validarContrasena('0123456789', 'ana')).not.toThrow();
  });

  it('rol válido o inválido', () => {
    expect(validarRol('operador')).toBe('operador');
    expect(() => validarRol('jefe')).toThrow('El rol debe ser admin u operador');
  });

  it('los errores de validación indican el campo', () => {
    let error;
    try {
      validarContrasena('x', 'ana');
    } catch (e) {
      error = e;
    }
    expect(error?.detalles).toEqual([{ campo: 'contrasena', mensaje: 'La contraseña debe tener al menos 10 caracteres' }]);
  });
});
