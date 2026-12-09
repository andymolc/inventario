// Repositorio de sesiones (PostgreSQL). Solo guarda la huella del token, nunca el token.
export function crearRepositorioSesiones(db) {
  return {
    async crear({ tokenHash, usuarioId, creadaEn, expiraEn }) {
      await db.query('INSERT INTO sesiones (token_hash, usuario_id, creada_en, expira_en) VALUES ($1, $2, $3, $4)', [
        tokenHash,
        usuarioId,
        creadaEn,
        expiraEn,
      ]);
    },

    // Sesión no vencida a la hora `ahora`, con su usuario. Devuelve
    // { id, nombre, rol, expiraEn } (id del usuario) o null.
    async buscarVigente(tokenHash, ahora) {
      const { rows } = await db.query(
        `SELECT u.id, u.nombre, u.rol, s.expira_en AS "expiraEn"
         FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
         WHERE s.token_hash = $1 AND s.expira_en > $2`,
        [tokenHash, ahora],
      );
      return rows[0] ?? null;
    },

    async borrar(tokenHash) {
      await db.query('DELETE FROM sesiones WHERE token_hash = $1', [tokenHash]);
    },

    async borrarVencidas(ahora) {
      const { rowCount } = await db.query('DELETE FROM sesiones WHERE expira_en <= $1', [ahora]);
      return rowCount;
    },
  };
}
