import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { leerArchivo, MAX_FILAS } from '../src/infrastructure/archivos/leerArchivo.js';

const csv = (texto) => Buffer.from(texto, 'utf8');

async function xlsx(filas, { otraHojaPrimero = false } = {}) {
  const libro = new ExcelJS.Workbook();
  if (otraHojaPrimero) libro.addWorksheet('Datos').addRows(filas);
  else libro.addWorksheet('Hoja1').addRows(filas);
  libro.addWorksheet('Otra').addRow(['nada']);
  return Buffer.from(await libro.xlsx.writeBuffer());
}

describe('leerArchivo: CSV', () => {
  it('lee un CSV separado por punto y coma con encabezado en mayúsculas', async () => {
    const r = await leerArchivo(csv('SKU;Cantidad\nCAM-001;10\nZAP-001;3\n'), 'carga.csv');
    expect(r.formato).toBe('csv');
    expect(r.filas).toEqual([
      { fila: 2, sku: 'CAM-001', cantidad: '10' },
      { fila: 3, sku: 'ZAP-001', cantidad: '3' },
    ]);
  });

  it('lee un CSV separado por comas', async () => {
    const r = await leerArchivo(csv('sku,cantidad\r\nCAM-001,5\r\n'), 'carga.csv');
    expect(r.filas).toEqual([{ fila: 2, sku: 'CAM-001', cantidad: '5' }]);
  });

  it('quita el BOM, recorta espacios e ignora columnas extra y su orden', async () => {
    const r = await leerArchivo(csv('﻿nombre; Cantidad ;  sku \nCamisa; 7 ; CAM-001 \n'), 'carga.csv');
    expect(r.filas).toEqual([{ fila: 2, sku: 'CAM-001', cantidad: '7' }]);
  });

  it('descarta filas vacías y conserva el número de fila real', async () => {
    const r = await leerArchivo(csv('sku,cantidad\nCAM-001,1\n\n  \n , \nZAP-001,2\n'), 'carga.csv');
    expect(r.filas.map((f) => f.fila)).toEqual([2, 6]);
  });

  it('conserva celdas con datos incompletos para que la validación las marque', async () => {
    const r = await leerArchivo(csv('sku,cantidad\nCAM-001,\n,4\n'), 'carga.csv');
    expect(r.filas).toEqual([
      { fila: 2, sku: 'CAM-001', cantidad: '' },
      { fila: 3, sku: '', cantidad: '4' },
    ]);
  });
});

describe('leerArchivo: Excel', () => {
  it('lee la primera hoja de un .xlsx con números como número', async () => {
    const buffer = await xlsx([
      ['SKU', 'Cantidad'],
      ['CAM-001', 10],
      [null, null],
      ['ZAP-001', '3'],
    ]);
    const r = await leerArchivo(buffer, 'carga.xlsx');
    expect(r.formato).toBe('xlsx');
    expect(r.filas).toEqual([
      { fila: 2, sku: 'CAM-001', cantidad: 10 },
      { fila: 4, sku: 'ZAP-001', cantidad: '3' },
    ]);
  });

  it('usa el resultado de las fórmulas', async () => {
    const libro = new ExcelJS.Workbook();
    const hoja = libro.addWorksheet('Hoja1');
    hoja.addRow(['sku', 'cantidad']);
    hoja.addRow(['CAM-001', { formula: '2*3', result: 6 }]);
    const r = await leerArchivo(Buffer.from(await libro.xlsx.writeBuffer()), 'carga.xlsx');
    expect(r.filas[0].cantidad).toBe(6);
  });

  it('rechaza un .xlsx que no es un Excel válido', async () => {
    await expect(leerArchivo(csv('sku,cantidad\nA,1'), 'carga.xlsx')).rejects.toMatchObject({
      name: 'ErrorValidacion',
      codigo: 'ARCHIVO_INVALIDO',
    });
  });
});

describe('leerArchivo: rechazos', () => {
  it('faltan columnas', async () => {
    await expect(leerArchivo(csv('sku,precio\nCAM-001,10\n'), 'carga.csv')).rejects.toMatchObject({
      name: 'ErrorValidacion',
      codigo: 'COLUMNAS_FALTANTES',
      message: expect.stringContaining('sku y cantidad'),
    });
  });

  it.each(['carga.xls', 'carga.pdf', 'carga'])('formato no soportado (%s)', async (nombre) => {
    await expect(leerArchivo(csv('sku,cantidad\nA,1\n'), nombre)).rejects.toMatchObject({
      codigo: 'FORMATO_NO_SOPORTADO',
      message: expect.stringContaining('.xlsx'),
    });
  });

  it('formato no soportado: un .csv con contenido binario', async () => {
    await expect(leerArchivo(Buffer.from([0x00, 0x01, 0x02, 0x03]), 'carga.csv')).rejects.toMatchObject({
      codigo: 'FORMATO_NO_SOPORTADO',
    });
  });

  it('sin filas de datos', async () => {
    await expect(leerArchivo(csv('sku,cantidad\n\n'), 'carga.csv')).rejects.toMatchObject({ codigo: 'ARCHIVO_VACIO' });
    await expect(leerArchivo(Buffer.alloc(0), 'carga.csv')).rejects.toMatchObject({ codigo: 'ARCHIVO_VACIO' });
  });

  it(`más de ${MAX_FILAS} filas`, async () => {
    const filas = Array.from({ length: MAX_FILAS + 1 }, (_, i) => `SKU-${i},1`).join('\n');
    await expect(leerArchivo(csv(`sku,cantidad\n${filas}\n`), 'carga.csv')).rejects.toMatchObject({
      codigo: 'DEMASIADAS_FILAS',
      message: expect.stringContaining('5000'),
    });
  });

  it(`acepta exactamente ${MAX_FILAS} filas`, async () => {
    const filas = Array.from({ length: MAX_FILAS }, (_, i) => `SKU-${i},1`).join('\n');
    const r = await leerArchivo(csv(`sku,cantidad\n${filas}\n`), 'carga.csv');
    expect(r.filas).toHaveLength(MAX_FILAS);
  });

  it('más de 5000 filas en Excel', async () => {
    const buffer = await xlsx([['sku', 'cantidad'], ...Array.from({ length: MAX_FILAS + 1 }, (_, i) => [`S-${i}`, 1])]);
    await expect(leerArchivo(buffer, 'carga.xlsx')).rejects.toMatchObject({ codigo: 'DEMASIADAS_FILAS' });
  });

  it('archivo de más de 2 MB', async () => {
    const grande = Buffer.alloc(2 * 1024 * 1024 + 1, 'a');
    await expect(leerArchivo(grande, 'carga.csv')).rejects.toMatchObject({ codigo: 'ARCHIVO_DEMASIADO_GRANDE' });
  });
});

describe('leerArchivo: columna opcional de stock mínimo', () => {
  it('lee "Stock Minimo" en un CSV; la celda vacía queda como texto vacío', async () => {
    const r = await leerArchivo(csv('sku,cantidad,Stock Minimo\nCAM-001,10,4\nZAP-001,3,\n'), 'carga.csv');
    expect(r.filas).toEqual([
      { fila: 2, sku: 'CAM-001', cantidad: '10', stockMinimo: '4' },
      { fila: 3, sku: 'ZAP-001', cantidad: '3', stockMinimo: '' },
    ]);
  });

  it('acepta "stock_minimo" y "Stock mínimo" en cualquier posición', async () => {
    const r1 = await leerArchivo(csv('stock_minimo;sku;cantidad\n7;CAM-001;1\n'), 'carga.csv');
    expect(r1.filas[0]).toMatchObject({ sku: 'CAM-001', stockMinimo: '7' });
    const r2 = await leerArchivo(csv('sku,cantidad,Stock mínimo\nCAM-001,1,0\n'), 'carga.csv');
    expect(r2.filas[0].stockMinimo).toBe('0');
  });

  it('lee stock_minimo de un .xlsx como número', async () => {
    const buffer = await xlsx([
      ['sku', 'cantidad', 'stock_minimo'],
      ['CAM-001', 10, 8],
      ['ZAP-001', 2, null],
    ]);
    const r = await leerArchivo(buffer, 'carga.xlsx');
    expect(r.filas).toEqual([
      { fila: 2, sku: 'CAM-001', cantidad: 10, stockMinimo: 8 },
      { fila: 3, sku: 'ZAP-001', cantidad: 2, stockMinimo: '' },
    ]);
  });

  it('sin la columna, las filas no traen stockMinimo', async () => {
    const r = await leerArchivo(csv('sku,cantidad\nCAM-001,1\n'), 'carga.csv');
    expect(r.filas[0]).not.toHaveProperty('stockMinimo');
  });
});
