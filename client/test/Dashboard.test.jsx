import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/api/index.js';
import Dashboard from '../src/features/dashboard/Dashboard.jsx';
import { categoriasDashboard, estancados, reabastecer, rotacion } from './datosDashboard.js';

vi.mock('../src/api/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    api: { dashboardCategorias: vi.fn(), dashboardRotacion: vi.fn(), dashboardEstancados: vi.fn(), dashboardReabastecer: vi.fn() },
  };
});

function Ubicacion() {
  const { search } = useLocation();
  return <output data-testid="url">{search}</output>;
}

const renderizar = (ruta = '/') =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route
          path="/"
          element={
            <>
              <Dashboard />
              <Ubicacion />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.resetAllMocks();
  api.dashboardCategorias.mockResolvedValue(categoriasDashboard);
  api.dashboardRotacion.mockImplementation(async (d) => rotacion(d));
  api.dashboardEstancados.mockImplementation(async (d) => estancados(d));
  api.dashboardReabastecer.mockResolvedValue(reabastecer);
});

describe('Dashboard: unidades por categoría', () => {
  it('muestra una tarjeta por categoría con su valor y el total general', async () => {
    renderizar();
    const tarjetas = await screen.findByRole('list', { name: 'Unidades por categoría' });
    const items = within(tarjetas).getAllByRole('listitem');
    expect(items.map((i) => i.textContent)).toEqual(['telas0', 'camisas1.284', 'pantalones40', 'zapatos3', 'sombreros12']);
    expect(screen.getByTestId('total-general')).toHaveTextContent('1.339');
  });

  it('dibuja una barra por categoría, en el mismo orden, con su valor visible', async () => {
    renderizar();
    const barras = await screen.findAllByTestId('barra');
    expect(barras.map((b) => b.getAttribute('aria-label'))).toEqual([
      'telas: 0 unidades',
      'camisas: 1.284 unidades',
      'pantalones: 40 unidades',
      'zapatos: 3 unidades',
      'sombreros: 12 unidades',
    ]);
    expect(within(barras[1]).getByText('1.284')).toBeInTheDocument();
    // Una categoría en 0 no dibuja barra, pero sí muestra su valor.
    expect(barras[0].querySelector('path')).toBeNull();
    expect(within(barras[0]).getByText('0')).toBeInTheDocument();
  });

  it('muestra un tooltip con la categoría y el valor al enfocar una barra', async () => {
    renderizar();
    const barras = await screen.findAllByTestId('barra');
    act(() => barras[2].focus());
    expect(screen.getByRole('tooltip')).toHaveTextContent('40 unidades · pantalones');
    act(() => barras[2].blur());
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('inventario vacío: todo en 0 y el gráfico indica que no hay unidades', async () => {
    api.dashboardCategorias.mockResolvedValue({
      categorias: categoriasDashboard.categorias.map((c) => ({ ...c, unidades: 0 })),
      total: 0,
    });
    renderizar();
    expect(await screen.findByText('No hay unidades en stock.')).toBeInTheDocument();
    expect(screen.getByTestId('total-general')).toHaveTextContent('0');
    expect(screen.queryAllByTestId('barra')).toHaveLength(0);
  });
});

describe('Dashboard: alta rotación y estancados', () => {
  it('pide 30 y 60 días por defecto y muestra ambas tablas', async () => {
    renderizar();
    const top = await screen.findByRole('table', { name: 'Alta rotación' });
    expect(within(top).getAllByRole('row')).toHaveLength(3);
    expect(within(top).getByText('CAM-001-M-BLA')).toBeInTheDocument();
    const quietos = await screen.findByRole('table', { name: /Estancados/ });
    expect(within(quietos).getByText('sin salidas')).toBeInTheDocument();
    expect(api.dashboardRotacion).toHaveBeenCalledWith(30);
    expect(api.dashboardEstancados).toHaveBeenCalledWith(60);
  });

  it('cambiar el período de rotación a 7 pide dias=7 y lo refleja en la URL', async () => {
    const user = userEvent.setup();
    renderizar();
    await screen.findByRole('table', { name: 'Alta rotación' });
    const campo = screen.getByLabelText('Días', { selector: '#dias-rotacion' });
    await user.clear(campo);
    await user.type(campo, '7');
    await waitFor(() => expect(api.dashboardRotacion).toHaveBeenLastCalledWith(7));
    expect(screen.getByTestId('url')).toHaveTextContent('rotacion=7');
    const top = await screen.findByRole('table', { name: 'Alta rotación' });
    await waitFor(() => expect(within(top).getAllByRole('row')[1]).toHaveTextContent('9'));
  });

  it.each(['0', '400'])('un valor fuera de rango (%s) muestra el error y no recalcula', async (valor) => {
    renderizar();
    await screen.findByRole('table', { name: /Estancados/ });
    const campo = screen.getByLabelText('Días', { selector: '#dias-estancados' });
    const llamadas = api.dashboardEstancados.mock.calls.length;
    fireEvent.change(campo, { target: { value: valor } });
    expect(await screen.findByText('Debe ser un número entero entre 1 y 365')).toBeInTheDocument();
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(api.dashboardEstancados).toHaveBeenCalledTimes(llamadas);
    expect(screen.getByTestId('url')).not.toHaveTextContent('estancados=');
  });

  it('al abrir con ?estancados=90 usa 90 días', async () => {
    renderizar('/?estancados=90');
    await screen.findByRole('table', { name: /Estancados/ });
    expect(api.dashboardEstancados).toHaveBeenCalledWith(90);
    expect(screen.getByLabelText('Días', { selector: '#dias-estancados' })).toHaveValue(90);
    expect(screen.getByText(/últimos 90 días o más/)).toBeInTheDocument();
  });
});

describe('Dashboard: por reabastecer', () => {
  it('muestra el total y los productos en orden de urgencia, con enlace a sus movimientos', async () => {
    renderizar();
    const tabla = await screen.findByRole('table', { name: 'Por reabastecer' });
    expect(screen.getByTestId('total-reabastecer')).toHaveTextContent('2 productos');
    const filas = within(tabla).getAllByRole('row').slice(1);
    expect(filas.map((f) => within(f).getByRole('link').textContent)).toEqual(['PAN-REP-001', 'SOM-REP-002']);
    expect(filas[1]).toHaveTextContent(/2\s*10\s*8$/);
    expect(within(filas[0]).getByRole('link')).toHaveAttribute('href', '/movimientos?sku=PAN-REP-001');
  });

  it('sin productos por reabastecer lo indica', async () => {
    api.dashboardReabastecer.mockResolvedValue({ total: 0, productos: [] });
    renderizar();
    expect(await screen.findByText('No hay productos por reabastecer.')).toBeInTheDocument();
    expect(screen.getByTestId('total-reabastecer')).toHaveTextContent('0 productos');
    expect(screen.queryByRole('table', { name: 'Por reabastecer' })).not.toBeInTheDocument();
  });
});
