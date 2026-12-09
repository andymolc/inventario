// Genera datos de ejemplo: ~30 productos y movimientos de los últimos 90 días.
// Es reproducible (semilla fija) y nunca deja el stock negativo.
import { hoyNegocio } from '../reloj.js';
import { conTransaccion } from '../db/pool.js';

const DIAS = 90;

// Perfiles de comportamiento, para que el dashboard muestre casos claros.
// alta: muchas salidas y reposición; normal: pocas salidas; estancado: sin salidas
// en los últimos ~65 días; nunca: nunca se vendió; agotado: termina en 0; nuevo: ingresó hace pocos días.
const CATALOGO = {
  telas: [
    ['TEL-LIN-NAT', 'Lino natural (metro)', 'normal'],
    ['TEL-ALG-PIM', 'Algodón pima (metro)', 'alta'],
    ['TEL-SED-BLA', 'Seda blanca (metro)', 'estancado'],
    ['TEL-DEN-AZU', 'Denim azul (metro)', 'normal'],
    ['TEL-GAB-BEI', 'Gabardina beige (metro)', 'nunca'],
    ['TEL-FRA-GRI', 'Franela gris (metro)', 'nuevo'],
  ],
  camisas: [
    ['CAM-001-S-BLA', 'Camisa Oxford S blanca', 'alta'],
    ['CAM-001-M-BLA', 'Camisa Oxford M blanca', 'alta'],
    ['CAM-001-L-BLA', 'Camisa Oxford L blanca', 'normal'],
    ['CAM-002-M-AZU', 'Camisa de lino M azul', 'normal'],
    ['CAM-002-L-AZU', 'Camisa de lino L azul', 'estancado'],
    ['CAM-003-M-NEG', 'Camisa de vestir M negra', 'agotado'],
  ],
  pantalones: [
    ['PAN-001-30-AZU', 'Jean clásico 30 azul', 'alta'],
    ['PAN-001-32-AZU', 'Jean clásico 32 azul', 'alta'],
    ['PAN-002-32-BEI', 'Chino 32 beige', 'normal'],
    ['PAN-002-34-BEI', 'Chino 34 beige', 'estancado'],
    ['PAN-003-32-NEG', 'Pantalón de vestir 32 negro', 'normal'],
    ['PAN-004-30-VER', 'Cargo 30 verde', 'nunca'],
  ],
  zapatos: [
    ['ZAP-001-40-NEG', 'Zapato de cuero 40 negro', 'alta'],
    ['ZAP-001-42-NEG', 'Zapato de cuero 42 negro', 'normal'],
    ['ZAP-002-41-BLA', 'Tenis urbano 41 blanco', 'alta'],
    ['ZAP-002-43-BLA', 'Tenis urbano 43 blanco', 'normal'],
    ['ZAP-003-39-CAF', 'Mocasín 39 café', 'estancado'],
    ['ZAP-004-40-MAR', 'Bota 40 marrón', 'agotado'],
  ],
  sombreros: [
    ['SOM-001-M-NEG', 'Fedora M negro', 'normal'],
    ['SOM-001-L-NEG', 'Fedora L negro', 'normal'],
    ['SOM-002-U-BEI', 'Panamá beige', 'alta'],
    ['SOM-003-U-AZU', 'Gorra azul', 'nuevo'],
    ['SOM-004-U-PAJ', 'Sombrero de paja', 'estancado'],
    ['SOM-005-M-GRI', 'Boina M gris', 'nunca'],
  ],
};

// Generador pseudoaleatorio con semilla (mulberry32).
function generador(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fechaHace(hoy, dias) {
  const [a, m, d] = hoy.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d - dias)).toISOString().slice(0, 10);
}

// Stock mínimo de ejemplo para 8 de los productos, sin usar el generador de azar
// (así los movimientos no cambian): cada 8 productos, uno queda por reabastecer
// (mínimo = stock + 5) y otro con un mínimo holgado (la mitad de su stock).
export function minimoDeEjemplo(indice, stock) {
  if (indice >= 32) return null;
  if (indice % 8 === 0) return stock + 5;
  if (indice % 8 === 4) return Math.floor(stock / 2);
  return null;
}

// Simula día a día los movimientos de un producto según su perfil.
// Devuelve [{ tipo, cantidad, dias }] en orden cronológico (dias = días atrás).
export function simular(perfil, azar) {
  const entre = (min, max) => min + Math.floor(azar() * (max - min + 1));
  const movs = [];
  let stock = 0;
  const entrada = (cantidad, dias) => {
    movs.push({ tipo: 'entrada', cantidad, dias });
    stock += cantidad;
  };
  const salida = (cantidad, dias) => {
    const c = Math.min(cantidad, stock);
    if (c > 0) {
      movs.push({ tipo: 'salida', cantidad: c, dias });
      stock -= c;
    }
  };

  if (perfil === 'nuevo') {
    entrada(entre(15, 30), entre(2, 8));
    return movs;
  }
  if (perfil === 'nunca') {
    entrada(entre(10, 25), entre(70, 85));
    return movs;
  }

  const inicio = DIAS - 1 - entre(0, 4);
  entrada(perfil === 'alta' ? entre(40, 60) : entre(15, 30), inicio);
  for (let d = inicio - 1; d >= 0; d -= 1) {
    if (perfil === 'alta') {
      if (azar() < 0.6) salida(entre(1, 6), d);
      if (stock < 10) entrada(entre(30, 50), d);
    } else if (perfil === 'normal') {
      if (azar() < 0.2) salida(entre(1, 3), d);
      if (stock < 5) entrada(20, d);
    } else if (perfil === 'estancado') {
      if (d > 65 && azar() < 0.15) salida(entre(1, 2), d);
    } else if (perfil === 'agotado') {
      if (azar() < 0.3) salida(entre(1, 3), d);
      if (d === 3) salida(stock, d);
    }
  }
  return movs;
}

/**
 * Carga los datos de ejemplo en la base configurada.
 * - reset: vacía antes productos y movimientos (las categorías se conservan).
 * Lanza un error si ya hay productos y no se pidió reset.
 */
export async function sembrar({ reset = false, hoy = hoyNegocio(), semilla = 20261208 } = {}) {
  return conTransaccion(async (cliente) => {
    if (reset) {
      await cliente.query('TRUNCATE movimientos, productos RESTART IDENTITY CASCADE');
    } else {
      const { rows } = await cliente.query('SELECT count(*)::int AS n FROM productos');
      if (rows[0].n > 0) {
        const e = new Error(
          `La base ya tiene ${rows[0].n} productos. Usa "npm run seed -- --reset" para borrar productos y movimientos y volver a sembrar.`,
        );
        e.codigo = 'BASE_CON_DATOS';
        throw e;
      }
    }

    const { rows: categorias } = await cliente.query('SELECT id, nombre FROM categorias');
    const idCategoria = Object.fromEntries(categorias.map((c) => [c.nombre, c.id]));
    const azar = generador(semilla);

    const productos = [];
    for (const [categoria, lista] of Object.entries(CATALOGO)) {
      for (const [sku, nombre, perfil] of lista) {
        const movs = simular(perfil, azar);
        const stock = movs.reduce((s, m) => s + (m.tipo === 'entrada' ? m.cantidad : -m.cantidad), 0);
        productos.push({ sku, nombre, categoriaId: idCategoria[categoria], stock, movs });
      }
    }

    const { rows: insertados } = await cliente.query(
      `INSERT INTO productos (sku, nombre, categoria_id, stock, stock_minimo)
       SELECT * FROM unnest($1::text[], $2::text[], $3::int[], $4::int[], $5::int[])
       RETURNING id, sku`,
      [
        productos.map((p) => p.sku),
        productos.map((p) => p.nombre),
        productos.map((p) => p.categoriaId),
        productos.map((p) => p.stock),
        productos.map((p, i) => minimoDeEjemplo(i, p.stock)),
      ],
    );
    const idPorSku = new Map(insertados.map((r) => [r.sku, r.id]));

    const movimientos = productos.flatMap((p) => p.movs.map((m) => ({ ...m, productoId: idPorSku.get(p.sku) })));
    await cliente.query(
      `INSERT INTO movimientos (producto_id, tipo, cantidad, fecha, creado_en)
       SELECT producto_id, tipo, cantidad, fecha, fecha::timestamp + make_interval(secs => orden)
       FROM unnest($1::int[], $2::text[], $3::int[], $4::date[], $5::int[]) AS t(producto_id, tipo, cantidad, fecha, orden)`,
      [
        movimientos.map((m) => m.productoId),
        movimientos.map((m) => m.tipo),
        movimientos.map((m) => m.cantidad),
        movimientos.map((m) => fechaHace(hoy, m.dias)),
        movimientos.map((_, i) => i),
      ],
    );

    // Comprobación de coherencia antes del commit: stock = entradas - salidas.
    const { rows: incoherentes } = await cliente.query(`
      SELECT p.sku FROM productos p LEFT JOIN movimientos m ON m.producto_id = p.id
      GROUP BY p.id
      HAVING p.stock <> COALESCE(SUM(CASE WHEN m.tipo = 'entrada' THEN m.cantidad ELSE -m.cantidad END), 0)`);
    if (incoherentes.length > 0) {
      throw new Error(`Stock incoherente en: ${incoherentes.map((r) => r.sku).join(', ')}`);
    }

    return {
      productos: productos.length,
      movimientos: movimientos.length,
      unidades: productos.reduce((s, p) => s + p.stock, 0),
    };
  });
}
