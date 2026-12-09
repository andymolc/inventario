import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/api/index.js';
import { hoyLocal } from '../src/compartido/fechas.js';
import Movimientos from '../src/features/movimientos/Movimientos.jsx';
import { camisa, errorApi, zapato } from './datos.js';

vi.mock('../src/api/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    api: { productos: vi.fn(), producto: vi.fn(), movimientos: vi.fn(), registrarMovimiento: vi.fn() },
  };
});

const historialInicial = [{ id: 1, tipo: 'entrada', cantidad: 10, fecha: '2026-12-01' }];

function renderizar(ruta = '/movimientos') {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/movimientos" element={<Movimientos />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  api.productos.mockResolvedValue([camisa, zapato]);
  api.producto.mockImplementation(async (sku) => [camisa, zapato].find((p) => p.sku === sku));
  api.movimientos.mockResolvedValue(historialInicial);
});

describe('Pantalla de registro de movimientos', () => {
  it('al elegir un SKU muestra su nombre y stock actual, con la fecha de hoy por defecto', async () => {
    const user = userEvent.setup();
    renderizar();
    await screen.findByRole('option', { name: /CAM-001/ });
    await user.selectOptions(screen.getByLabelText('Producto (SKU)'), 'CAM-001');
    expect(await screen.findByText(/Camisa Oxford blanca \(camisas\)/)).toBeInTheDocument();
    expect(screen.getByTestId('stock-actual')).toHaveTextContent('10');
    expect(screen.getByLabelText('Fecha')).toHaveValue(hoyLocal());
  });

  it('registro desde la pantalla: muestra el movimiento registrado y el stock actualizado', async () => {
    const user = userEvent.setup();
    api.registrarMovimiento.mockResolvedValue({
      movimiento: { id: 2, sku: 'CAM-001', tipo: 'salida', cantidad: 2, fecha: '2026-12-08' },
      stock: 8,
    });
    renderizar('/movimientos?sku=CAM-001');
    await screen.findByTestId('stock-actual');

    await user.click(screen.getByLabelText('Salida (descarga)'));
    await user.type(screen.getByLabelText('Cantidad'), '2');
    await user.clear(screen.getByLabelText('Fecha'));
    await user.type(screen.getByLabelText('Fecha'), '2026-12-08');
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));

    expect(api.registrarMovimiento).toHaveBeenCalledWith({ sku: 'CAM-001', tipo: 'salida', cantidad: 2, fecha: '2026-12-08' });
    expect(await screen.findByRole('status')).toHaveTextContent('salida de 2 unidades');
    expect(screen.getByRole('status')).toHaveTextContent('Stock actual: 8');
    expect(screen.getByTestId('stock-actual')).toHaveTextContent('8');
  });

  it('rechazo visible: muestra el stock insuficiente y no borra lo ingresado', async () => {
    const user = userEvent.setup();
    api.registrarMovimiento.mockRejectedValue(
      errorApi(409, 'STOCK_INSUFICIENTE', 'Stock insuficiente: hay 10 disponibles y se pidió una salida de 15', {
        disponible: 10,
      }),
    );
    renderizar('/movimientos?sku=CAM-001');
    await screen.findByTestId('stock-actual');

    await user.click(screen.getByLabelText('Salida (descarga)'));
    await user.type(screen.getByLabelText('Cantidad'), '15');
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Stock insuficiente: hay 10 disponibles');
    expect(screen.getByLabelText('Cantidad')).toHaveValue(15);
    expect(screen.getByLabelText('Salida (descarga)')).toBeChecked();
    expect(screen.getByTestId('stock-actual')).toHaveTextContent('10');
    expect(screen.getByText(/registra un movimiento del tipo contrario/)).toBeInTheDocument();
  });

  it('muestra el historial y el nuevo movimiento aparece primero tras registrarlo', async () => {
    const user = userEvent.setup();
    renderizar('/movimientos?sku=CAM-001');
    const tabla = await screen.findByRole('table', { name: 'Historial de movimientos' });
    expect(within(tabla).getAllByRole('row')).toHaveLength(2);

    api.registrarMovimiento.mockResolvedValue({
      movimiento: { id: 2, sku: 'CAM-001', tipo: 'entrada', cantidad: 5, fecha: '2026-12-08' },
      stock: 15,
    });
    api.movimientos.mockResolvedValue([{ id: 2, tipo: 'entrada', cantidad: 5, fecha: '2026-12-08' }, ...historialInicial]);

    await user.type(screen.getByLabelText('Cantidad'), '5');
    await user.click(screen.getByRole('button', { name: 'Registrar movimiento' }));

    await waitFor(() => expect(within(tabla).getAllByRole('row')).toHaveLength(3));
    const primera = within(tabla).getAllByRole('row')[1];
    expect(primera).toHaveTextContent('2026-12-08');
    expect(primera).toHaveTextContent('+5');
  });
});
