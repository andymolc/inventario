// Stock mínimo opcional por producto: NULL significa "sin mínimo".
// No reescribe datos: los productos existentes quedan sin mínimo.

export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE productos
      ADD COLUMN stock_minimo integer
      CONSTRAINT productos_stock_minimo_no_negativo CHECK (stock_minimo >= 0);
  `);
};

export const down = (pgm) => {
  pgm.sql('ALTER TABLE productos DROP COLUMN stock_minimo');
};
