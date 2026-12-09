// Hasher argon2id y tokens de sesión.
import { describe, expect, it } from 'vitest';
import { hasherArgon2 } from '../src/infrastructure/seguridad/hasherArgon2.js';
import { tokens } from '../src/infrastructure/seguridad/tokens.js';

describe('hasher argon2id', () => {
  it('produce un hash argon2id que verifica la contraseña correcta y no otra', async () => {
    const hash = await hasherArgon2.hash('una-clave-larga');
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=4\$/);
    expect(hash).not.toContain('una-clave-larga');
    expect(await hasherArgon2.verificar(hash, 'una-clave-larga')).toBe(true);
    expect(await hasherArgon2.verificar(hash, 'otra-clave-larga')).toBe(false);
  });

  it('dos hashes de la misma contraseña son distintos (sal aleatoria)', async () => {
    expect(await hasherArgon2.hash('una-clave-larga')).not.toBe(await hasherArgon2.hash('una-clave-larga'));
  });

  it('un hash malformado no lanza: devuelve false', async () => {
    expect(await hasherArgon2.verificar('no-es-un-hash', 'x')).toBe(false);
  });
});

describe('tokens de sesión', () => {
  it('son aleatorios, base64url y de 43 caracteres', () => {
    const a = tokens.nuevo();
    const b = tokens.nuevo();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
  });

  it('la huella es SHA-256 determinista y no contiene el token', () => {
    const t = tokens.nuevo();
    expect(tokens.huella(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(tokens.huella(t)).toBe(tokens.huella(t));
    expect(tokens.huella(t)).not.toBe(tokens.huella(tokens.nuevo()));
  });
});
