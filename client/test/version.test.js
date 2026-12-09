import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { VERSION_APP } from '../src/compartido/version.js';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const raiz = (archivo) => resolve(RAIZ, archivo);
const versionRaiz = JSON.parse(readFileSync(raiz('package.json'), 'utf8')).version;

describe('versión y título', () => {
  it('VERSION_APP es la versión del package.json raíz', () => {
    expect(versionRaiz).toMatch(/^\d+\.\d+\.\d+/);
    expect(VERSION_APP).toBe(versionRaiz);
  });

  it('el título de la pestaña es "Inventario"', () => {
    const html = readFileSync(raiz('client/index.html'), 'utf8');
    expect(html).toMatch(/<title>Inventario<\/title>/);
  });
});
