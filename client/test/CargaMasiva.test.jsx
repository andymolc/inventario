import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/api/index.js';
import CargaMasiva from '../src/features/cargas/CargaMasiva.jsx';
import { errorApi } from './datos.js';

vi.mock('../src/api/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, api: { vistaPreviaCarga: vi.fn(), aplicarCarga: vi.fn() } };
});

const ok = (fila, sku, cantidad, stockActual, stockResultante, avisos = []) => ({
  fila,
  sku,
  cantidad,
  producto: { sku, nombre: `Producto ${sku}` },
  stockActual,
  stockResultante,
  errores: [],
  avisos,
});

const vistaValida = {
  tipo: 'entrada',
  fecha: '2026-12-08',
  formato: 'csv',
  filas: [ok(2, 'CAM-001', 10, 5, 15), ok(3, 'ZAP-001', 3, 0, 3)],
  resumen: { validas: 2, conErrores: 0, unidades: 13, movimientos: 2 },
};

const vistaConErrores = {
  ...vistaValida,
  filas: [
    ok(2, 'CAM-001', 10, 5, 15),
    { fila: 3, sku: 'NO-EXISTE', cantidad: 1, errores: [{ codigo: 'SKU_INEXISTENTE', mensaje: 'SKU inexistente' }], avisos: [] },
    { fila: 4, sku: 'ZAP-001', cantidad: '1.5', errores: [{ codigo: 'CANTIDAD_INVALIDA', mensaje: 'La cantidad debe ser un número entero mayor que 0' }], avisos: [] },
  ],
  resumen: { validas: 1, conErrores: 2, unidades: 10, movimientos: 1 },
};

const avisoRepetido = { codigo: 'SKU_REPETIDO', mensaje: 'SKU repetido en las filas 2, 5: se suman 7 unidades en un solo movimiento', filas: [2, 5], total: 7 };
const vistaRepetidos = {
  ...vistaValida,
  filas: [ok(2, 'CAM-001', 3, 5, 12, [avisoRepetido]), ok(5, 'cam-001', 4, 5, 12, [avisoRepetido])],
  resumen: { validas: 2, conErrores: 0, unidades: 7, movimientos: 1 },
};

const renderizar = () =>
  render(
    <MemoryRouter>
      <CargaMasiva />
    </MemoryRouter>,
  );

async function subirYVer(user, { tipo } = {}) {
  if (tipo) await user.click(screen.getByLabelText(tipo));
  const archivo = new File(['sku,cantidad\nCAM-001,10\n'], 'carga.csv', { type: 'text/csv' });
  await user.upload(screen.getByLabelText('Archivo'), archivo);
  await user.click(screen.getByRole('button', { name: 'Vista previa' }));
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('CargaMasiva', () => {
  it('ofrece descargar la plantilla', () => {
    renderizar();
    expect(screen.getByRole('link', { name: 'Descargar plantilla' })).toHaveAttribute('href', '/api/cargas/plantilla');
  });

  it('envía tipo, fecha y archivo para la vista previa', async () => {
    const user = userEvent.setup();
    api.vistaPreviaCarga.mockResolvedValue(vistaValida);
    renderizar();
    await subirYVer(user, { tipo: 'Descarga (salida)' });
    const datos = api.vistaPreviaCarga.mock.calls[0][0];
    expect(datos.get('tipo')).toBe('salida');
    expect(datos.get('fecha')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(datos.get('archivo').name).toBe('carga.csv');
  });

  it('con errores muestra los mensajes por fila y deja deshabilitado "Aplicar carga"', async () => {
    const user = userEvent.setup();
    api.vistaPreviaCarga.mockResolvedValue(vistaConErrores);
    renderizar();
    await subirYVer(user);
    const tabla = await screen.findByRole('table', { name: 'Filas del archivo' });
    const filas = within(tabla).getAllByRole('row');
    expect(filas[2]).toHaveTextContent('Error: SKU inexistente');
    expect(filas[2]).toHaveClass('fila-error');
    expect(filas[3]).toHaveTextContent('Error: La cantidad debe ser un número entero mayor que 0');
    expect(screen.getByTestId('resumen')).toHaveTextContent('1 filas válidas · 2 con errores · 10 unidades · 1 movimientos a registrar');
    expect(screen.getByText(/corrige los errores en el archivo y vuelve a subirlo/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aplicar carga' })).toBeDisabled();
  });

  it('una vista previa solo con avisos de SKU repetido los muestra y permite aplicar', async () => {
    const user = userEvent.setup();
    api.vistaPreviaCarga.mockResolvedValue(vistaRepetidos);
    renderizar();
    await subirYVer(user);
    const tabla = await screen.findByRole('table', { name: 'Filas del archivo' });
    expect(within(tabla).getAllByText(/Aviso: SKU repetido en las filas 2, 5/)).toHaveLength(2);
    expect(screen.getByTestId('resumen')).toHaveTextContent('1 movimientos a registrar');
    expect(screen.getByRole('button', { name: 'Aplicar carga' })).toBeEnabled();
  });

  it('aplicar: confirma los movimientos registrados y limpia el formulario', async () => {
    const user = userEvent.setup();
    api.vistaPreviaCarga.mockResolvedValue(vistaValida);
    api.aplicarCarga.mockResolvedValue({ registrados: 2, tipo: 'entrada', fecha: '2026-12-08', movimientos: [] });
    renderizar();
    await subirYVer(user);
    await user.click(await screen.findByRole('button', { name: 'Aplicar carga' }));
    expect(api.aplicarCarga).toHaveBeenCalledWith({
      tipo: 'entrada',
      fecha: '2026-12-08',
      filas: [
        { fila: 2, sku: 'CAM-001', cantidad: 10 },
        { fila: 3, sku: 'ZAP-001', cantidad: 3 },
      ],
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Carga aplicada: 2 movimientos de entrada registrados');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Archivo').files).toHaveLength(0);
  });

  it('un 409 al aplicar reemplaza la tabla por la vista previa recalculada', async () => {
    const user = userEvent.setup();
    api.vistaPreviaCarga.mockResolvedValue({ ...vistaValida, tipo: 'salida' });
    const recalculada = {
      filas: [
        { ...ok(2, 'CAM-001', 4, 2, undefined), errores: [{ codigo: 'STOCK_INSUFICIENTE', mensaje: 'Stock insuficiente: hay 2 disponibles', disponible: 2 }] },
        ok(3, 'ZAP-001', 3, 4, 1),
      ],
      resumen: { validas: 1, conErrores: 1, unidades: 3, movimientos: 1 },
    };
    api.aplicarCarga.mockRejectedValue(
      errorApi(409, 'CARGA_CON_ERRORES', 'La carga tiene errores y no se aplicó ningún movimiento.', recalculada),
    );
    renderizar();
    await subirYVer(user);
    await user.click(await screen.findByRole('button', { name: 'Aplicar carga' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('no se aplicó ningún movimiento');
    const tabla = screen.getByRole('table', { name: 'Filas del archivo' });
    expect(within(tabla).getAllByRole('row')[1]).toHaveTextContent('Error: Stock insuficiente: hay 2 disponibles');
    expect(screen.getByRole('button', { name: 'Aplicar carga' })).toBeDisabled();
  });

  it('pide un archivo antes de la vista previa', async () => {
    const user = userEvent.setup();
    renderizar();
    await user.click(screen.getByRole('button', { name: 'Vista previa' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Elige un archivo');
    expect(api.vistaPreviaCarga).not.toHaveBeenCalled();
  });
});

describe('CargaMasiva: stock mínimo', () => {
  const conMinimo = (f, stockMinimo, actual, nuevo) => ({ ...f, stockMinimo, stockMinimoActual: actual, stockMinimoNuevo: nuevo });
  const vistaMinimo = {
    ...vistaValida,
    filas: [conMinimo(ok(2, 'CAM-001', 10, 5, 15), 8, 5, 8), conMinimo(ok(3, 'ZAP-001', 3, 0, 3), '', 4, 4)],
  };

  it('explica la columna opcional stock_minimo', () => {
    renderizar();
    expect(screen.getByText(/agrega una columna/)).toHaveTextContent('stock_minimo');
  });

  it('sin la columna no muestra "Mínimo" en la vista previa', async () => {
    const user = userEvent.setup();
    api.vistaPreviaCarga.mockResolvedValue(vistaValida);
    renderizar();
    await subirYVer(user);
    const tabla = await screen.findByRole('table', { name: 'Filas del archivo' });
    expect(within(tabla).queryByRole('columnheader', { name: 'Mínimo' })).not.toBeInTheDocument();
  });

  it('muestra "5 → 8" cuando la fila cambia el mínimo, y envía stockMinimo al aplicar', async () => {
    const user = userEvent.setup();
    api.vistaPreviaCarga.mockResolvedValue(vistaMinimo);
    api.aplicarCarga.mockResolvedValue({ registrados: 2, tipo: 'entrada', fecha: '2026-12-08', movimientos: [] });
    renderizar();
    await subirYVer(user);
    const tabla = await screen.findByRole('table', { name: 'Filas del archivo' });
    expect(within(tabla).getByRole('columnheader', { name: 'Mínimo' })).toBeInTheDocument();
    const filas = within(tabla).getAllByRole('row');
    expect(within(filas[1]).getByText('5 → 8')).toBeInTheDocument();
    expect(within(filas[2]).getByText('4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Aplicar carga' }));
    expect(api.aplicarCarga).toHaveBeenCalledWith({
      tipo: 'entrada',
      fecha: '2026-12-08',
      filas: [
        { fila: 2, sku: 'CAM-001', cantidad: 10, stockMinimo: 8 },
        { fila: 3, sku: 'ZAP-001', cantidad: 3, stockMinimo: '' },
      ],
    });
  });

  it('muestra el error de mínimos distintos y no deja aplicar', async () => {
    const user = userEvent.setup();
    const error = { codigo: 'STOCK_MINIMO_DISTINTO', mensaje: 'El SKU tiene stocks mínimos distintos en las filas 2, 3' };
    api.vistaPreviaCarga.mockResolvedValue({
      ...vistaValida,
      filas: [
        { ...ok(2, 'CAM-001', 3, 5, 10), stockMinimo: 5, errores: [error] },
        { ...ok(3, 'CAM-001', 2, 5, 10), stockMinimo: 7, errores: [error] },
      ],
      resumen: { validas: 0, conErrores: 2, unidades: 0, movimientos: 0 },
    });
    renderizar();
    await subirYVer(user);
    const tabla = await screen.findByRole('table', { name: 'Filas del archivo' });
    expect(within(tabla).getAllByText(/Error: El SKU tiene stocks mínimos distintos/)).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Aplicar carga' })).toBeDisabled();
  });
});
