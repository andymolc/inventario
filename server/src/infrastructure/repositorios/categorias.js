// Repositorio de categorías (PostgreSQL).
export function crearRepositorioCategorias(db) {
  return {
    async listar() {
      const { rows } = await db.query('SELECT id, nombre FROM categorias ORDER BY id');
      return rows;
    },

    async existe(id) {
      const { rowCount } = await db.query('SELECT 1 FROM categorias WHERE id = $1', [id]);
      return rowCount > 0;
    },
  };
}
