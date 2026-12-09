import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/api/index.js';
import ProductosLista from '../src/features/productos/ProductosLista.jsx';
import { camisa, categorias, errorApi, zapato } from './datos.js';

vi.mock('../src/api/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, api: { categorias: vi.fn(), productos: vi.fn(), eliminarProducto: vi.fn() } };
});

function renderizar() {
  return render(
    <MemoryRouter>
      <ProductosLista />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  api.categorias.mockResolvedValue(categorias);
  api.productos.mockImplementation(async (categoriaId) =>
    categoriaId ? [camisa, zapato].filter((p) => String(p.categoriaId) === String(categoriaId)) : [camisa, zapato],
  );
});

describe('ProductosLista', () => {
  it('muestra SKU, nombre, categoría y stock de cada producto', async () => {
    renderizar();
    const fila = (await screen.findByText('CAM-001')).closest('tr');
    expect(within(fila).getByText('Camisa Oxford blanca')).toBeInTheDocument();
    expect(within(fila).getByText('camisas')).toBeInTheDocument();
    expect(within(fila).getByText('10')).toBeInTheDocument();
    expect(screen.getByText('ZAP-001')).toBeInTheDocument();
  });

  it('filtra por categoría', async () => {
    const user = userEvent.setup();
    renderizar();
    await screen.findByText('CAM-001');
    await user.selectOptions(screen.getByLabelText(/categoría/i), 'zapatos');
    await waitFor(() => expect(screen.queryByText('CAM-001')).not.toBeInTheDocument());
    expect(api.productos).toHaveBeenLastCalledWith('4');
    expect(screen.getByText('ZAP-001')).toBeInTheDocument();
  });

  it('pide confirmación y muestra el error 409 al eliminar un producto con movimientos', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    api.eliminarProducto.mockRejectedValue(
      errorApi(409, 'PRODUCTO_CON_MOVIMIENTOS', 'No se puede eliminar CAM-001: tiene movimientos registrados'),
    );
    renderizar();
    const fila = (await screen.findByText('CAM-001')).closest('tr');
    await user.click(within(fila).getByRole('button', { name: 'Eliminar' }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('CAM-001'));
    expect(await screen.findByRole('alert')).toHaveTextContent('tiene movimientos registrados');
    expect(screen.getByText('CAM-001')).toBeInTheDocument();
  });

  it('no elimina si el usuario cancela la confirmación', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderizar();
    const fila = (await screen.findByText('CAM-001')).closest('tr');
    await user.click(within(fila).getByRole('button', { name: 'Eliminar' }));
    expect(api.eliminarProducto).not.toHaveBeenCalled();
  });
});

describe('ProductosLista: stock mínimo', () => {
  it('muestra el mínimo y marca en rojo con "Por reabastecer" solo los productos por reabastecer', async () => {
    api.productos.mockResolvedValue([
      { ...zapato, id: 2, sku: 'ZAP-001', stock: 3, stockMinimo: 10, porReabastecer: true },
      { ...zapato, id: 3, sku: 'ZAP-002', stock: 6, stockMinimo: 5, porReabastecer: false },
      { ...camisa, stockMinimo: null, porReabastecer: false },
    ]);
    renderizar();
    expect(await screen.findByRole('columnheader', { name: 'Mínimo' })).toBeInTheDocument();

    const alerta = screen.getByText('ZAP-001').closest('tr');
    expect(alerta).toHaveClass('fila-alerta');
    expect(within(alerta).getByText('Por reabastecer')).toBeInTheDocument();
    expect(within(alerta).getByText('10')).toBeInTheDocument();

    const normal = screen.getByText('ZAP-002').closest('tr');
    expect(normal).not.toHaveClass('fila-alerta');
    expect(within(normal).queryByText('Por reabastecer')).not.toBeInTheDocument();

    const sinMinimo = screen.getByText('CAM-001').closest('tr');
    expect(within(sinMinimo).queryByText('Por reabastecer')).not.toBeInTheDocument();
    expect(screen.getAllByText('Por reabastecer')).toHaveLength(1);
  });
});
