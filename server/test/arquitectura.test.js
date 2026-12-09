// Reglas de dependencia entre capas (ver docs/arquitectura.md).
// Recorre los import de server/src y falla si una capa importa lo que no debe.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

function archivos(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? archivos(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : [],
  );
}

const PATRON_IMPORT = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

// Devuelve los import de un archivo: { especificador, capa } donde capa es la
// carpeta de primer nivel de src a la que apunta, o 'npm' para paquetes.
function importsDe(archivo) {
  const codigo = readFileSync(archivo, 'utf8');
  return [...codigo.matchAll(PATRON_IMPORT)].map((m) => {
    const especificador = m[1] ?? m[2] ?? m[3];
    if (!especificador.startsWith('.')) {
      return { especificador, capa: especificador.startsWith('node:') ? 'node' : 'npm' };
    }
    const destino = relative(SRC, resolve(dirname(archivo), especificador));
    return { especificador, capa: destino.startsWith('..') ? 'fuera' : capaDe(destino) };
  });
}

function capaDe(rutaRelativa) {
  const partes = rutaRelativa.split(sep);
  if (partes[0] === 'interfaces') return 'interfaces';
  return partes.length > 1 ? partes[0] : 'raiz';
}

const CAPAS = ['domain', 'application', 'infrastructure', 'interfaces'];
const PERMITIDAS = {
  domain: ['domain'],
  application: ['application', 'domain'],
  infrastructure: ['infrastructure', 'application', 'domain', 'npm', 'node'],
  interfaces: ['interfaces', 'application', 'domain', 'npm', 'node'],
};
const PROHIBIDOS_EN_INTERFACES = ['pg', 'pg-pool', 'node-pg-migrate'];

function violaciones() {
  const lista = [];
  for (const archivo of archivos(SRC)) {
    const capa = capaDe(relative(SRC, archivo));
    if (!CAPAS.includes(capa)) continue;
    for (const imp of importsDe(archivo)) {
      const permitido =
        PERMITIDAS[capa].includes(imp.capa) && !(capa === 'interfaces' && PROHIBIDOS_EN_INTERFACES.includes(imp.especificador));
      if (!permitido) lista.push(`${relative(SRC, archivo)} → ${imp.especificador} (${imp.capa})`);
    }
  }
  return lista;
}

describe('arquitectura del servidor', () => {
  it('existen las capas', () => {
    const presentes = readdirSync(SRC).filter((n) => CAPAS.includes(n));
    expect(presentes).toContain('domain');
  });

  it('las dependencias apuntan hacia el dominio', () => {
    expect(violaciones()).toEqual([]);
  });

  it('hash, tokens y límites solo viven en infrastructure/ e interfaces/', () => {
    const SEGURIDAD = ['node:crypto', 'crypto', 'argon2', 'bcrypt', 'bcryptjs', 'helmet', 'express-rate-limit'];
    const indebidos = archivos(SRC)
      .filter((a) => ['domain', 'application'].includes(capaDe(relative(SRC, a))))
      .flatMap((a) => importsDe(a).filter((i) => SEGURIDAD.includes(i.especificador)).map((i) => `${relative(SRC, a)} → ${i.especificador}`));
    expect(indebidos).toEqual([]);
  });

  it('detecta los distintos tipos de import', () => {
    const codigo = `import a from 'pg';\nimport { b } from "../x.js";\nexport { c } from './y.js';\nimport 'z';\nawait import('w');`;
    expect([...codigo.matchAll(PATRON_IMPORT)].map((m) => m[1] ?? m[2] ?? m[3])).toEqual(['pg', '../x.js', './y.js', 'z', 'w']);
  });
});
