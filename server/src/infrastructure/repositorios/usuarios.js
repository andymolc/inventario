// Repositorio de cuentas de usuario (PostgreSQL).
export function crearRepositorioUsuarios(db) {
  return {
    // Busca sin distinguir mayúsculas. Devuelve { id, nombre, rol, hash } o null.
    async buscarPorNombre(nombre) {
      const { rows } = await db.query('SELECT id, nombre, rol, hash FROM usuarios WHERE lower(nombre) = lower($1)', [nombre]);
      return rows[0] ?? null;
    },

    async crear({ nombre, hash, rol }) {
      const { rows } = await db.query(
        'INSERT INTO usuarios (nombre, hash, rol) VALUES ($1, $2, $3) RETURNING id, nombre, rol',
        [nombre, hash, rol],
      );
      return rows[0];
    },

    async contar() {
      const { rows } = await db.query('SELECT count(*)::int AS n FROM usuarios');
      return rows[0].n;
    },
  };
}
