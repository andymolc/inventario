// Índice para las consultas del dashboard: salidas por período.

export const up = (pgm) => {
  pgm.sql('CREATE INDEX movimientos_tipo_fecha_idx ON movimientos (tipo, fecha)');
};

export const down = (pgm) => {
  pgm.sql('DROP INDEX movimientos_tipo_fecha_idx');
};
