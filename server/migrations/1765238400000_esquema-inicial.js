// Esquema inicial del inventario: categorías, productos y movimientos.

export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE categorias (
      id serial PRIMARY KEY,
      nombre text NOT NULL UNIQUE
    );

    CREATE TABLE productos (
      id serial PRIMARY KEY,
      sku text NOT NULL,
      nombre text NOT NULL,
      categoria_id integer NOT NULL REFERENCES categorias (id),
      stock integer NOT NULL DEFAULT 0 CONSTRAINT productos_stock_no_negativo CHECK (stock >= 0),
      creado_en timestamptz NOT NULL DEFAULT now(),
      actualizado_en timestamptz NOT NULL DEFAULT now()
    );

    CREATE UNIQUE INDEX productos_sku_unico ON productos (lower(sku));
    CREATE INDEX productos_categoria_idx ON productos (categoria_id);

    CREATE TABLE movimientos (
      id serial PRIMARY KEY,
      producto_id integer NOT NULL REFERENCES productos (id) ON DELETE RESTRICT,
      tipo text NOT NULL CONSTRAINT movimientos_tipo_valido CHECK (tipo IN ('entrada', 'salida')),
      cantidad integer NOT NULL CONSTRAINT movimientos_cantidad_positiva CHECK (cantidad > 0),
      fecha date NOT NULL,
      creado_en timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX movimientos_producto_idx ON movimientos (producto_id, fecha DESC, creado_en DESC);

    INSERT INTO categorias (nombre) VALUES
      ('telas'), ('camisas'), ('pantalones'), ('zapatos'), ('sombreros');
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE movimientos;
    DROP TABLE productos;
    DROP TABLE categorias;
  `);
};
