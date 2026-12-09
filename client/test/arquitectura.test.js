// Reglas de la estructura del cliente (ver docs/arquitectura.md):
// - solo src/api/ habla con el servidor (fetch y rutas /api);
// - una feature no importa otra feature;
// - compartido/ no importa features/ ni api/.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

function archivos(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? archivos(join(dir, e.name)) : /\.(js|jsx)$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

const relativo = (archivo) => relative(SRC, archivo).split(sep).join('/');
const fuera = (carpeta) => archivos(SRC).filter((a) => !relativo(a).startsWith(`${carpeta}/`));

function importsRelativos(archivo) {
  const codigo = readFileSync(archivo, 'utf8');
  return [...codigo.matchAll(/(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]/g)].map((m) =>
    relative(SRC, resolve(dirname(archivo), m[1])).split(sep).join('/'),
  );
}

describe('arquitectura del cliente', () => {
  it('existen la capa api y las features', () => {
    expect(readdirSync(join(SRC, 'features')).sort()).toEqual(['cargas', 'dashboard', 'movimientos', 'productos', 'sesion']);
    expect(readdirSync(join(SRC, 'api'))).toContain('index.js');
  });

  it('solo src/api/ usa fetch o rutas /api', () => {
    const infractores = fuera('api').filter((a) => /\bfetch\s*\(|['"`]\/api/.test(readFileSync(a, 'utf8')));
    expect(infractores.map(relativo)).toEqual([]);
  });

  it('una feature no importa otra feature', () => {
    const cruces = archivos(join(SRC, 'features')).flatMap((archivo) => {
      const propia = relativo(archivo).split('/')[1];
      return importsRelativos(archivo)
        .filter((destino) => destino.startsWith('features/') && destino.split('/')[1] !== propia)
        .map((destino) => `${relativo(archivo)} → ${destino}`);
    });
    expect(cruces).toEqual([]);
  });

  it('las features importan la api solo por su índice', () => {
    const directos = archivos(join(SRC, 'features')).flatMap((archivo) =>
      importsRelativos(archivo)
        .filter((destino) => destino.startsWith('api/') && destino !== 'api/index.js')
        .map((destino) => `${relativo(archivo)} → ${destino}`),
    );
    expect(directos).toEqual([]);
  });

  it('compartido/ no importa features/ ni api/', () => {
    const indebidos = archivos(join(SRC, 'compartido')).flatMap((archivo) =>
      importsRelativos(archivo)
        .filter((destino) => destino.startsWith('features/') || destino.startsWith('api/'))
        .map((destino) => `${relativo(archivo)} → ${destino}`),
    );
    expect(indebidos).toEqual([]);
  });
});
