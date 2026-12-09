// Cuentas de usuario, sesiones y autor de cada movimiento.
// No modifica datos existentes: los movimientos anteriores quedan sin autor.

export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE usuarios (
      id serial PRIMARY KEY,
      nombre text NOT NULL,
      hash text NOT NULL,
      rol text NOT NULL CONSTRAINT usuarios_rol_valido CHECK (rol IN ('admin', 'operador')),
      creado_en timestamptz NOT NULL DEFAULT now()
    );

    CREATE UNIQUE INDEX usuarios_nombre_unico ON usuarios (lower(nombre));

    CREATE TABLE sesiones (
      token_hash text PRIMARY KEY,
      usuario_id integer NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
      creada_en timestamptz NOT NULL,
      expira_en timestamptz NOT NULL
    );

    CREATE INDEX sesiones_expira_idx ON sesiones (expira_en);

    ALTER TABLE movimientos
      ADD COLUMN usuario_id integer REFERENCES usuarios (id) ON DELETE RESTRICT;
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    ALTER TABLE movimientos DROP COLUMN usuario_id;
    DROP TABLE sesiones;
    DROP TABLE usuarios;
  `);
};
