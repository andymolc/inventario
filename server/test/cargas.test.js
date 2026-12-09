import { describe, expect, it } from 'vitest';
import { hoyNegocio } from '../src/infrastructure/reloj.js';
import { pool, query } from '../src/infrastructure/db/pool.js';
import { crearCasosCargas } from '../src/application/cargas.js';
import { crearRepositorios } from '../src/infrastructure/repositorios/index.js';
import { api, CATEGORIA, crearProducto, registrarMovimiento } from './helpers.js';

async function productoConStock(sku, stock, categoriaId = CATEGORIA.camisas) {
  await crearProducto({ sku, nombre: `Producto ${sku}`, categoriaId });
  if (stock > 0) await registrarMovimiento({ sku, tipo: 'entrada', cantidad: stock });
}

const stockDe = async (sku) => (await api().get(`/api/productos/${sku}`)).body.stock;
const contarMovimientos = async () => (await query('SELECT count(*)::int AS n FROM movimientos')).rows[0].n;

function vistaPrevia(contenido, { tipo = 'entrada', fecha, nombre = 'carga.csv' } = {}) {
  const req = api().post('/api/cargas/vista-previa').field('tipo', tipo);
  if (fecha !== undefined) req.field('fecha', fecha);
  return req.attach('archivo', Buffer.from(contenido, 'utf8'), nombre);
}

const fila = (fila, sku, cantidad) => ({ fila, sku, cantidad });

// Validación de cargas: el caso de uso con los repositorios reales.
const casosCargas = crearCasosCargas({ productos: crearRepositorios(pool).productos });
const validarCarga = (_db, entrada) => casosCargas.validar(entrada);
const aplicar = (cuerpo) => api().post('/api/cargas/aplicar').send(cuerpo);

function mañanaNegocio() {
  const [a, m, d] = hoyNegocio().split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

describe('validarCarga: errores detectados', () => {
  it('SKU inexistente', async () => {
    const r = await validarCarga(pool, { tipo: 'entrada', filas: [fila(2, 'NO-EXISTE', 1)] });
    expect(r.filas[0].errores).toEqual([expect.objectContaining({ codigo: 'SKU_INEXISTENTE', mensaje: 'SKU inexistente' })]);
  });

  it('SKU vacío', async () => {
    const r = await validarCarga(pool, { tipo: 'entrada', filas: [fila(2, '  ', 1)] });
    expect(r.filas[0].errores.map((e) => e.codigo)).toEqual(['SKU_VACIO']);
  });

  it.each(['0', '-2', '1.5', 'abc', '', 0, -1, 2.5])('cantidad inválida (%j)', async (cantidad) => {
    await productoConStock('CAM-001', 0);
    const r = await validarCarga(pool, { tipo: 'entrada', filas: [fila(2, 'CAM-001', cantidad)] });
    expect(r.filas[0].errores.map((e) => e.codigo)).toEqual(['CANTIDAD_INVALIDA']);
  });

  it('acepta la cantidad como texto o número', async () => {
    await productoConStock('CAM-001', 0);
    const r = await validarCarga(pool, { tipo: 'entrada', filas: [fila(2, 'CAM-001', ' 10 '), fila(3, 'cam-001', 2)] });
    expect(r.filas.map((f) => f.cantidad)).toEqual([10, 2]);
    expect(r.resumen.conErrores).toBe(0);
  });

  it('descarga que dejaría stock negativo', async () => {
    await productoConStock('CAM-001', 4);
    const r = await validarCarga(pool, { tipo: 'salida', filas: [fila(2, 'CAM-001', 6)] });
    expect(r.filas[0].errores).toEqual([
      expect.objectContaining({ codigo: 'STOCK_INSUFICIENTE', disponible: 4, mensaje: expect.stringContaining('4 disponibles') }),
    ]);
  });

  it('resumen: válidas, con errores, unidades y movimientos', async () => {
    await productoConStock('CAM-001', 0);
    await productoConStock('ZAP-001', 0);
    const r = await validarCarga(pool, {
      tipo: 'entrada',
      filas: [fila(2, 'CAM-001', 3), fila(3, 'ZAP-001', 4), fila(4, 'CAM-001', 1), fila(5, 'NO-EXISTE', 9)],
    });
    expect(r.resumen).toEqual({ validas: 3, conErrores: 1, unidades: 8, movimientos: 2 });
  });
});

describe('SKUs repetidos en el archivo', () => {
  it('aviso de SKU repetido: se suman, stock resultante con el total y 1 movimiento', async () => {
    await productoConStock('CAM-001', 5);
    const r = await validarCarga(pool, { tipo: 'entrada', filas: [fila(2, 'CAM-001', '3'), fila(5, 'cam-001', '4')] });
    for (const f of r.filas) {
      expect(f.errores).toEqual([]);
      expect(f.avisos).toEqual([expect.objectContaining({ codigo: 'SKU_REPETIDO', filas: [2, 5], total: 7 })]);
      expect(f.stockResultante).toBe(12);
    }
    expect(r.resumen.movimientos).toBe(1);
  });

  it('descarga repetida que supera el stock: error en ambas filas con total y disponible', async () => {
    await productoConStock('CAM-001', 5);
    const r = await validarCarga(pool, { tipo: 'salida', filas: [fila(2, 'CAM-001', 3), fila(3, 'CAM-001', 3)] });
    for (const f of r.filas) {
      expect(f.errores).toEqual([
        expect.objectContaining({ codigo: 'STOCK_INSUFICIENTE', total: 6, disponible: 5, mensaje: expect.stringMatching(/total del SKU es 6/) }),
      ]);
    }
  });

  it('descarga repetida dentro del stock: válida con aviso y stock resultante 0', async () => {
    await productoConStock('CAM-001', 5);
    const r = await validarCarga(pool, { tipo: 'salida', filas: [fila(2, 'CAM-001', 2), fila(3, 'CAM-001', 3)] });
    expect(r.resumen.conErrores).toBe(0);
    expect(r.filas.map((f) => f.stockResultante)).toEqual([0, 0]);
    expect(r.filas[0].avisos[0].codigo).toBe('SKU_REPETIDO');
  });
});

describe('POST /api/cargas/vista-previa', () => {
  it('todas las filas válidas: 2 válidas, 0 errores y stock resultante 15 y 3', async () => {
    await productoConStock('CAM-001', 5);
    await productoConStock('ZAP-001', 0, CATEGORIA.zapatos);
    const res = await vistaPrevia('sku;cantidad\nCAM-001;10\nZAP-001;3\n');
    expect(res.status).toBe(200);
    expect(res.body.resumen).toEqual({ validas: 2, conErrores: 0, unidades: 13, movimientos: 2 });
    expect(res.body.filas.map((f) => [f.fila, f.producto.nombre, f.stockActual, f.stockResultante])).toEqual([
      [2, 'Producto CAM-001', 5, 15],
      [3, 'Producto ZAP-001', 0, 3],
    ]);
    expect(res.body.fecha).toBe(hoyNegocio());
    expect(res.body).not.toHaveProperty('grupos');
  });

  it('la vista previa no cambia el stock ni el historial', async () => {
    await productoConStock('CAM-001', 5);
    const antes = await contarMovimientos();
    await vistaPrevia('sku,cantidad\nCAM-001,10\n');
    expect(await stockDe('CAM-001')).toBe(5);
    expect(await contarMovimientos()).toBe(antes);
  });

  it('responde 200 aunque haya errores, con los errores por fila', async () => {
    const res = await vistaPrevia('sku,cantidad\nNO-EXISTE,1\n');
    expect(res.status).toBe(200);
    expect(res.body.resumen.conErrores).toBe(1);
  });

  it('acepta Excel', async () => {
    const ExcelJS = (await import('exceljs')).default;
    await productoConStock('CAM-001', 0);
    const libro = new ExcelJS.Workbook();
    libro.addWorksheet('Hoja1').addRows([['sku', 'cantidad'], ['CAM-001', 4]]);
    const res = await api()
      .post('/api/cargas/vista-previa')
      .field('tipo', 'entrada')
      .attach('archivo', Buffer.from(await libro.xlsx.writeBuffer()), 'carga.xlsx');
    expect(res.status).toBe(200);
    expect(res.body.formato).toBe('xlsx');
    expect(res.body.filas[0].stockResultante).toBe(4);
  });

  it('archivo de más de 2 MB: 400', async () => {
    const res = await api()
      .post('/api/cargas/vista-previa')
      .field('tipo', 'entrada')
      .attach('archivo', Buffer.alloc(2 * 1024 * 1024 + 10, 'a'), 'carga.csv');
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('ARCHIVO_DEMASIADO_GRANDE');
  });

  it('sin archivo, con tipo inválido o con fecha futura: 400', async () => {
    expect((await api().post('/api/cargas/vista-previa').field('tipo', 'entrada')).status).toBe(400);
    expect((await vistaPrevia('sku,cantidad\nA,1\n', { tipo: 'ajuste' })).status).toBe(400);
    const futura = await vistaPrevia('sku,cantidad\nA,1\n', { fecha: mañanaNegocio() });
    expect(futura.status).toBe(400);
    expect(futura.body.error.mensaje).toMatch(/posterior a hoy/);
  });

  it('faltan columnas: 400 sin vista previa', async () => {
    const res = await vistaPrevia('sku,precio\nA,1\n');
    expect(res.status).toBe(400);
    expect(res.body.error.codigo).toBe('COLUMNAS_FALTANTES');
  });
});

describe('POST /api/cargas/aplicar', () => {
  it('aplica una carga válida de 3 SKUs: 3 movimientos de entrada y stock actualizado', async () => {
    await productoConStock('CAM-001', 1);
    await productoConStock('ZAP-001', 0, CATEGORIA.zapatos);
    await productoConStock('SOM-001', 0, CATEGORIA.sombreros);
    const res = await aplicar({
      tipo: 'entrada',
      filas: [fila(2, 'CAM-001', 10), fila(3, 'ZAP-001', '3'), fila(4, 'SOM-001', 2)],
    });
    expect(res.status).toBe(201);
    expect(res.body.registrados).toBe(3);
    expect(res.body.movimientos.map((m) => [m.sku, m.tipo, m.cantidad])).toEqual(
      expect.arrayContaining([
        ['CAM-001', 'entrada', 10],
        ['ZAP-001', 'entrada', 3],
        ['SOM-001', 'entrada', 2],
      ]),
    );
    expect([await stockDe('CAM-001'), await stockDe('ZAP-001'), await stockDe('SOM-001')]).toEqual([11, 3, 2]);
  });

  it('aplicar un SKU repetido: un único movimiento de 7 unidades', async () => {
    await productoConStock('CAM-001', 0);
    const antes = await contarMovimientos();
    const res = await aplicar({ tipo: 'entrada', filas: [fila(2, 'CAM-001', 3), fila(3, 'cam-001', 4)] });
    expect(res.status).toBe(201);
    expect(res.body.movimientos).toEqual([expect.objectContaining({ sku: 'CAM-001', tipo: 'entrada', cantidad: 7 })]);
    expect(await contarMovimientos()).toBe(antes + 1);
    expect(await stockDe('CAM-001')).toBe(7);
  });

  it('con errores no aplica nada: 409 con la vista previa recalculada', async () => {
    await productoConStock('CAM-001', 2);
    const antes = await contarMovimientos();
    const res = await aplicar({ tipo: 'salida', filas: [fila(2, 'CAM-001', 1), fila(3, 'NO-EXISTE', 1)] });
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('CARGA_CON_ERRORES');
    expect(res.body.error.detalles.resumen.conErrores).toBe(1);
    expect(await contarMovimientos()).toBe(antes);
    expect(await stockDe('CAM-001')).toBe(2);
  });

  it('el stock cambió entre la vista previa y la aplicación: rechaza todo y muestra la fila con disponible 2', async () => {
    await productoConStock('CAM-001', 4);
    await productoConStock('ZAP-001', 4, CATEGORIA.zapatos);
    const previa = await vistaPrevia('sku,cantidad\nCAM-001,4\nZAP-001,1\n', { tipo: 'salida' });
    expect(previa.body.resumen.conErrores).toBe(0);

    await registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 2 });
    const antes = await contarMovimientos();

    const res = await aplicar({ tipo: 'salida', filas: previa.body.filas.map(({ fila: n, sku, cantidad }) => fila(n, sku, cantidad)) });
    expect(res.status).toBe(409);
    const falla = res.body.error.detalles.filas.find((f) => f.sku === 'CAM-001');
    expect(falla.errores[0]).toMatchObject({ codigo: 'STOCK_INSUFICIENTE', disponible: 2 });
    expect(await contarMovimientos()).toBe(antes);
    expect(await stockDe('ZAP-001')).toBe(4);
  });

  it('fecha por defecto: todos los movimientos con la fecha actual', async () => {
    await productoConStock('CAM-001', 0);
    await productoConStock('ZAP-001', 0, CATEGORIA.zapatos);
    const res = await aplicar({ tipo: 'entrada', filas: [fila(2, 'CAM-001', 1), fila(3, 'ZAP-001', 1)] });
    expect(res.body.movimientos.map((m) => m.fecha)).toEqual([hoyNegocio(), hoyNegocio()]);
  });

  it('usa la fecha indicada para todos los movimientos', async () => {
    await productoConStock('CAM-001', 0);
    const res = await aplicar({ tipo: 'entrada', fecha: '2026-12-01', filas: [fila(2, 'CAM-001', 1)] });
    expect(res.status).toBe(201);
    expect(res.body.movimientos[0].fecha).toBe('2026-12-01');
  });

  it('fecha futura: 400 y no registra nada', async () => {
    await productoConStock('CAM-001', 0);
    const res = await aplicar({ tipo: 'entrada', fecha: mañanaNegocio(), filas: [fila(2, 'CAM-001', 1)] });
    expect(res.status).toBe(400);
    expect(await stockDe('CAM-001')).toBe(0);
  });

  it('sin filas: 400', async () => {
    expect((await aplicar({ tipo: 'entrada', filas: [] })).status).toBe(400);
  });

  it('acepta 5000 filas', async () => {
    await productoConStock('CAM-001', 0);
    const filas = Array.from({ length: 5000 }, (_, i) => fila(i + 2, 'CAM-001-LARGO-PARA-PROBAR-TAMANO'.slice(0, 7), 1));
    const res = await aplicar({ tipo: 'entrada', filas });
    expect(res.status).toBe(201);
    expect(await stockDe('CAM-001')).toBe(5000);
  });
});

describe('concurrencia', () => {
  it('una descarga masiva y una salida individual simultáneas nunca dejan stock negativo', async () => {
    for (let i = 0; i < 5; i += 1) {
      await query('TRUNCATE movimientos, productos RESTART IDENTITY CASCADE');
      await productoConStock('CAM-001', 5);
      await productoConStock('ZAP-001', 5, CATEGORIA.zapatos);
      const [carga, individual] = await Promise.all([
        aplicar({ tipo: 'salida', filas: [fila(2, 'ZAP-001', 1), fila(3, 'CAM-001', 4)] }),
        registrarMovimiento({ sku: 'CAM-001', tipo: 'salida', cantidad: 3 }),
      ]);
      const stock = await stockDe('CAM-001');
      expect(stock).toBeGreaterThanOrEqual(0);
      expect([carga.status, individual.status].sort()).toEqual([201, 409]);
      if (carga.status === 409) {
        expect(stock).toBe(2);
        expect(await stockDe('ZAP-001')).toBe(5);
        expect(await contarMovimientos()).toBe(3);
      } else {
        expect(stock).toBe(1);
        expect(await stockDe('ZAP-001')).toBe(4);
      }
    }
  });
});

describe('GET /api/cargas/plantilla', () => {
  it('descarga plantilla-carga.csv con encabezado sku,cantidad', async () => {
    const res = await api().get('/api/cargas/plantilla');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.headers['content-disposition']).toContain('plantilla-carga.csv');
    expect(res.text.split('\n')[0]).toBe('sku,cantidad');
  });

  it('la plantilla con un SKU existente pasa por la vista previa sin errores', async () => {
    const plantilla = (await api().get('/api/cargas/plantilla')).text;
    await productoConStock('CAM-002', 0);
    const res = await vistaPrevia(plantilla.replace('CAM-001-M-BLA', 'CAM-002'), { nombre: 'plantilla-carga.csv' });
    expect(res.status).toBe(200);
    expect(res.body.resumen).toMatchObject({ validas: 1, conErrores: 0 });
  });
});

describe('Stock mínimo en la carga masiva', () => {
  const minimoDe = async (sku) => (await api().get(`/api/productos/${sku}`)).body.stockMinimo;
  const fijarMinimo = (sku, stockMinimo) => api().patch(`/api/productos/${sku}`).send({ stockMinimo });

  it('la vista previa muestra el mínimo actual y el nuevo, y no cambia el producto', async () => {
    await productoConStock('CAM-001', 5);
    await fijarMinimo('CAM-001', 5);
    const res = await vistaPrevia('sku,cantidad,stock_minimo\nCAM-001,10,8\n');
    expect(res.status).toBe(200);
    expect(res.body.filas[0]).toMatchObject({ errores: [], stockMinimo: 8, stockMinimoActual: 5, stockMinimoNuevo: 8 });
    expect(await minimoDe('CAM-001')).toBe(5);
  });

  it('aplicar "CAM-001,10,8" deja el stock en 15 y el mínimo en 8', async () => {
    await productoConStock('CAM-001', 5);
    const vista = await vistaPrevia('sku,cantidad,stock_minimo\nCAM-001,10,8\n');
    const res = await aplicar({ tipo: 'entrada', filas: vista.body.filas.map(({ fila, sku, cantidad, stockMinimo }) => ({ fila, sku, cantidad, stockMinimo })) });
    expect(res.status).toBe(201);
    expect([await stockDe('CAM-001'), await minimoDe('CAM-001')]).toEqual([15, 8]);
  });

  it('también en una Descarga', async () => {
    await productoConStock('CAM-001', 5);
    const res = await aplicar({ tipo: 'salida', filas: [{ fila: 2, sku: 'CAM-001', cantidad: 2, stockMinimo: '4' }] });
    expect(res.status).toBe(201);
    expect([await stockDe('CAM-001'), await minimoDe('CAM-001')]).toEqual([3, 4]);
  });

  it('una celda vacía conserva el mínimo', async () => {
    await productoConStock('CAM-001', 5);
    await fijarMinimo('CAM-001', 8);
    const res = await aplicar({ tipo: 'entrada', filas: [{ fila: 2, sku: 'CAM-001', cantidad: 3, stockMinimo: '' }] });
    expect(res.status).toBe(201);
    expect([await stockDe('CAM-001'), await minimoDe('CAM-001')]).toEqual([8, 8]);
  });

  it('mínimos distintos para el mismo SKU impiden aplicar', async () => {
    await productoConStock('CAM-001', 5);
    const vista = await vistaPrevia('sku,cantidad,stock_minimo\nCAM-001,3,5\nCAM-001,2,7\n');
    expect(vista.body.filas.map((f) => f.errores.map((e) => e.codigo))).toEqual([['STOCK_MINIMO_DISTINTO'], ['STOCK_MINIMO_DISTINTO']]);
    const antes = await contarMovimientos();
    const res = await aplicar({
      tipo: 'entrada',
      filas: [
        { fila: 2, sku: 'CAM-001', cantidad: 3, stockMinimo: 5 },
        { fila: 3, sku: 'CAM-001', cantidad: 2, stockMinimo: 7 },
      ],
    });
    expect(res.status).toBe(409);
    expect(res.body.error.codigo).toBe('CARGA_CON_ERRORES');
    expect(await contarMovimientos()).toBe(antes);
    expect([await stockDe('CAM-001'), await minimoDe('CAM-001')]).toEqual([5, null]);
  });

  it('una carga con errores no cambia ningún mínimo', async () => {
    await productoConStock('CAM-001', 5);
    const res = await aplicar({
      tipo: 'entrada',
      filas: [
        { fila: 2, sku: 'CAM-001', cantidad: 10, stockMinimo: 8 },
        { fila: 3, sku: 'NO-EXISTE', cantidad: 1 },
      ],
    });
    expect(res.status).toBe(409);
    expect(await minimoDe('CAM-001')).toBeNull();
  });

  it('un mínimo inválido se marca en la vista previa', async () => {
    await productoConStock('CAM-001', 5);
    const res = await vistaPrevia('sku;cantidad;Stock Minimo\nCAM-001;1;-1\nCAM-001;1;2.5\nCAM-001;1;abc\n');
    expect(res.body.filas.map((f) => f.errores.map((e) => e.codigo))).toEqual([
      ['STOCK_MINIMO_INVALIDO'],
      ['STOCK_MINIMO_INVALIDO'],
      ['STOCK_MINIMO_INVALIDO'],
    ]);
  });
});
