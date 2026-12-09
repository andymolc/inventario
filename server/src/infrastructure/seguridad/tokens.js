// Tokens de sesión (implementa el puerto GeneradorTokens).
import { createHash, randomBytes } from 'node:crypto';

export const tokens = {
  // 32 bytes aleatorios (256 bits) en base64url: 43 caracteres.
  nuevo: () => randomBytes(32).toString('base64url'),
  // Huella que se guarda en la base: SHA-256 en hex. Basta un hash rápido
  // porque el token tiene 256 bits de entropía.
  huella: (token) => createHash('sha256').update(token).digest('hex'),
};
