import { parse } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { MAX_BYTES, MAX_FILAS } from '../../domain/carga.js';
import { invalido } from '../../domain/errores.js';

export { MAX_BYTES, MAX_FILAS };

const FIRMA_ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

const rechazo = (codigo, mensaje) => invalido(codigo, mensaje);
const formatoNoSoportado = () =>
  rechazo('FORMATO_NO_SOPORTADO', 'Formato no soportado: sube un archivo CSV (.csv) o Excel (.xlsx)');

function extension(nombre = '') {
  const punto = nombre.lastIndexOf('.');
  return punto === -1 ? '' : nombre.slice(punto + 1).toLowerCase();
}

export function detectarFormato(buffer, nombre) {
  const ext = extension(nombre);
  const esZip = buffer.length >= 4 && buffer.subarray(0, 4).equals(FIRMA_ZIP);
  if (ext === 'xlsx') {
    if (!esZip) throw rechazo('ARCHIVO_INVALIDO', 'El archivo .xlsx no es un Excel válido');
    return 'xlsx';
  }
  if (ext === 'csv' || ext === 'txt') {
    if (esZip || buffer.includes(0)) throw formatoNoSoportado();
    return 'csv';
  }
  throw formatoNoSoportado();
}

const normalizarEncabezado = (valor) => String(valor ?? '').replace(/\s+/g, '').toLowerCase();

// Encabezados aceptados para la columna opcional del stock mínimo ("stock_minimo",
// "Stock Minimo", "Stock mínimo"…): sin espacios, guiones bajos ni tildes.
const esColumnaMinimo = (encabezado) =>
  encabezado.normalize('NFD').replace(/[\u0300-\u036f_]/g, '') === 'stockminimo';

const estaVacia = (celdas) => celdas.every((c) => c === null || c === undefined || String(c).trim() === '');

function textoDe(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).trim();
}

// Recibe las filas crudas (la primera es el encabezado) y devuelve las filas de datos normalizadas.
function normalizar(filasCrudas) {
  const encabezado = (filasCrudas[0] ?? []).map(normalizarEncabezado);
  const iSku = encabezado.indexOf('sku');
  const iCantidad = encabezado.indexOf('cantidad');
  const iMinimo = encabezado.findIndex(esColumnaMinimo);
  if (iSku === -1 || iCantidad === -1) {
    throw rechazo('COLUMNAS_FALTANTES', 'El archivo debe tener una fila de encabezado con las columnas sku y cantidad');
  }

  const filas = [];
  filasCrudas.slice(1).forEach((celdas, i) => {
    if (estaVacia(celdas)) return;
    const cantidad = celdas[iCantidad];
    const fila = {
      fila: i + 2,
      sku: textoDe(celdas[iSku]),
      cantidad: typeof cantidad === 'number' ? cantidad : textoDe(cantidad),
    };
    // Solo si el archivo tiene la columna: una celda vacía queda como '' (no cambia el mínimo).
    if (iMinimo !== -1) {
      const minimo = celdas[iMinimo];
      fila.stockMinimo = typeof minimo === 'number' ? minimo : textoDe(minimo);
    }
    filas.push(fila);
  });

  if (filas.length === 0) throw rechazo('ARCHIVO_VACIO', 'El archivo no tiene filas de datos');
  if (filas.length > MAX_FILAS) {
    throw rechazo('DEMASIADAS_FILAS', `El archivo tiene ${filas.length} filas de datos; el máximo es ${MAX_FILAS}`);
  }
  return filas;
}

function filasCsv(buffer) {
  let texto = buffer.toString('utf8');
  if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1);
  const primeraLinea = texto.split(/\r?\n/, 1)[0];
  const delimitador = (primeraLinea.match(/;/g) ?? []).length > (primeraLinea.match(/,/g) ?? []).length ? ';' : ',';
  try {
    return parse(texto, { delimiter: delimitador, relax_column_count: true, skip_empty_lines: false, trim: true });
  } catch {
    throw rechazo('ARCHIVO_INVALIDO', 'No se pudo leer el archivo CSV');
  }
}

// Convierte el valor de una celda de exceljs en número o texto.
function valorCelda(valor) {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number' || typeof valor === 'string') return valor;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  if (typeof valor === 'object') {
    if ('result' in valor) return valorCelda(valor.result);
    if (Array.isArray(valor.richText)) return valor.richText.map((t) => t.text).join('');
    if ('text' in valor) return valorCelda(valor.text);
    if ('error' in valor) return String(valor.error);
  }
  return String(valor);
}

async function filasXlsx(buffer) {
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(buffer);
  } catch {
    throw rechazo('ARCHIVO_INVALIDO', 'No se pudo leer el archivo Excel');
  }
  const hoja = libro.worksheets[0];
  if (!hoja) throw rechazo('ARCHIVO_VACIO', 'El archivo no tiene filas de datos');
  if (hoja.actualRowCount > MAX_FILAS + 1) {
    throw rechazo('DEMASIADAS_FILAS', `El archivo tiene más de ${MAX_FILAS} filas de datos`);
  }
  const filas = [];
  for (let r = 1; r <= hoja.rowCount; r += 1) {
    const fila = hoja.getRow(r);
    const celdas = [];
    for (let c = 1; c <= Math.max(fila.cellCount, 1); c += 1) celdas.push(valorCelda(fila.getCell(c).value));
    filas.push(celdas);
  }
  return filas;
}

// Lee un CSV o .xlsx y devuelve { formato, filas: [{ fila, sku, cantidad, stockMinimo? }] }.
// `fila` es el número de fila en el archivo (el encabezado es la fila 1).
export async function leerArchivo(buffer, nombre) {
  if (!buffer || buffer.length === 0) throw rechazo('ARCHIVO_VACIO', 'El archivo está vacío');
  if (buffer.length > MAX_BYTES) throw rechazo('ARCHIVO_DEMASIADO_GRANDE', 'El archivo supera el máximo de 2 MB');
  const formato = detectarFormato(buffer, nombre);
  const crudas = formato === 'xlsx' ? await filasXlsx(buffer) : filasCsv(buffer);
  return { formato, filas: normalizar(crudas) };
}
