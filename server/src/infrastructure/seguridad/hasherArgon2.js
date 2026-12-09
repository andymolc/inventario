// Hash de contraseñas con argon2id (implementa el puerto Hasher).
import argon2 from 'argon2';

const OPCIONES = { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 4 };

export const hasherArgon2 = {
  hash: (texto) => argon2.hash(texto, OPCIONES),
  // Nunca lanza por una contraseña incorrecta ni por un hash malformado: devuelve false.
  async verificar(hash, texto) {
    try {
      return await argon2.verify(hash, texto);
    } catch {
      return false;
    }
  },
};
