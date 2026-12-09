import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/api/index.js';
import ProductoForm from '../src/features/productos/ProductoForm.jsx';
import { camisa, categorias, errorApi } from './datos.js';

vi.mock('../src/api/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    api: { categorias: vi.fn(), producto: vi.fn(), crearProducto: vi.fn(), editarProducto: vi.fn() },
  };
});

function renderizar(ruta) {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/productos" element={<p>Lista de productos</p>} />
        <Route path="/productos/nuevo" element={<ProductoForm />} />
        <Route path="/productos/:sku/editar" element={<ProductoForm />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  api.categorias.mockResolvedValue(categorias);
  api.producto.mockResolvedValue(camisa);
});

describe('ProductoForm: alta', () => {
  it('crea el producto con SKU, nombre y categoría, sin stock', async () => {
    const user = userEvent.setup();
    api.crearProducto.mockResolvedValue({ ...camisa, stock: 0 });
    renderizar('/productos/nuevo');
    await screen.findByRole('option', { name: 'camisas' });
    expect(screen.queryByLabelText(/stock/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('SKU'), 'CAM-001');
    await user.type(screen.getByLabelText('Nombre'), 'Camisa Oxford blanca');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'camisas');
    await user.click(screen.getByRole('button', { name: 'Crear producto' }));

    expect(api.crearProducto).toHaveBeenCalledWith({ sku: 'CAM-001', nombre: 'Camisa Oxford blanca', categoriaId: 2 });
    expect(await screen.findByText('Lista de productos')).toBeInTheDocument();
  });

  it('muestra el error de SKU duplicado y conserva lo ingresado', async () => {
    const user = userEvent.setup();
    api.crearProducto.mockRejectedValue(errorApi(409, 'SKU_DUPLICADO', 'Ya existe un producto con SKU CAM-001'));
    renderizar('/productos/nuevo');
    await screen.findByRole('option', { name: 'camisas' });
    await user.type(screen.getByLabelText('SKU'), 'CAM-001');
    await user.type(screen.getByLabelText('Nombre'), 'Camisa');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'camisas');
    await user.click(screen.getByRole('button', { name: 'Crear producto' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe un producto con SKU CAM-001');
    expect(screen.getByLabelText('SKU')).toHaveValue('CAM-001');
  });

  it('marca el campo con error de validación', async () => {
    const user = userEvent.setup();
    api.crearProducto.mockRejectedValue(
      errorApi(400, 'VALIDACION', 'El nombre es obligatorio', [{ campo: 'nombre', mensaje: 'El nombre es obligatorio' }]),
    );
    renderizar('/productos/nuevo');
    await screen.findByRole('option', { name: 'camisas' });
    await user.click(screen.getByRole('button', { name: 'Crear producto' }));
    await screen.findByRole('alert');
    expect(screen.getByLabelText('Nombre')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('ProductoForm: edición', () => {
  it('no permite cambiar el SKU ni el stock', async () => {
    renderizar('/productos/CAM-001/editar');
    expect(await screen.findByDisplayValue('Camisa Oxford blanca')).toBeInTheDocument();
    expect(screen.getByLabelText('SKU')).toHaveValue('CAM-001');
    expect(screen.getByLabelText('SKU')).toBeDisabled();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/stock/i)).not.toBeInTheDocument();
    expect(screen.getByText(/solo cambia registrando movimientos/)).toBeInTheDocument();
  });

  it('envía solo nombre y categoría al guardar', async () => {
    const user = userEvent.setup();
    api.editarProducto.mockResolvedValue(camisa);
    renderizar('/productos/CAM-001/editar');
    const nombre = await screen.findByDisplayValue('Camisa Oxford blanca');
    await user.clear(nombre);
    await user.type(nombre, 'Camisa Oxford celeste');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(api.editarProducto).toHaveBeenCalledWith('CAM-001', { nombre: 'Camisa Oxford celeste', categoriaId: 2 });
  });
});

describe('ProductoForm: stock mínimo', () => {
  const campoMinimo = () => screen.getByLabelText('Mínimo para reabastecer (opcional)');

  it('alta con mínimo: lo envía como número', async () => {
    const user = userEvent.setup();
    api.crearProducto.mockResolvedValue({ ...camisa, stock: 0, stockMinimo: 8 });
    renderizar('/productos/nuevo');
    await screen.findByRole('option', { name: 'camisas' });
    await user.type(screen.getByLabelText('SKU'), 'CAM-002');
    await user.type(screen.getByLabelText('Nombre'), 'Camisa');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'camisas');
    await user.type(campoMinimo(), '8');
    await user.click(screen.getByRole('button', { name: 'Crear producto' }));
    expect(api.crearProducto).toHaveBeenCalledWith({ sku: 'CAM-002', nombre: 'Camisa', categoriaId: 2, stockMinimo: 8 });
  });

  it('edición: carga el mínimo actual y lo quita con el campo vacío (null)', async () => {
    const user = userEvent.setup();
    api.producto.mockResolvedValue({ ...camisa, stockMinimo: 5 });
    api.editarProducto.mockResolvedValue(camisa);
    renderizar('/productos/CAM-001/editar');
    await screen.findByDisplayValue('Camisa Oxford blanca');
    expect(campoMinimo()).toHaveValue('5');
    await user.clear(campoMinimo());
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(api.editarProducto).toHaveBeenCalledWith('CAM-001', { nombre: 'Camisa Oxford blanca', categoriaId: 2, stockMinimo: null });
  });

  it('edición: cambia el mínimo a 12', async () => {
    const user = userEvent.setup();
    api.producto.mockResolvedValue({ ...camisa, stockMinimo: 5 });
    api.editarProducto.mockResolvedValue(camisa);
    renderizar('/productos/CAM-001/editar');
    await screen.findByDisplayValue('Camisa Oxford blanca');
    await user.clear(campoMinimo());
    await user.type(campoMinimo(), '12');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(api.editarProducto).toHaveBeenCalledWith('CAM-001', { nombre: 'Camisa Oxford blanca', categoriaId: 2, stockMinimo: 12 });
  });

  it('muestra el error de campo para -1', async () => {
    const user = userEvent.setup();
    const mensaje = 'El stock mínimo debe ser un número entero mayor o igual que 0';
    api.crearProducto.mockRejectedValue(errorApi(400, 'VALIDACION', mensaje, [{ campo: 'stockMinimo', mensaje }]));
    renderizar('/productos/nuevo');
    await screen.findByRole('option', { name: 'camisas' });
    await user.type(campoMinimo(), '-1');
    await user.click(screen.getByRole('button', { name: 'Crear producto' }));
    await screen.findByRole('alert');
    expect(api.crearProducto).toHaveBeenCalledWith(expect.objectContaining({ stockMinimo: -1 }));
    expect(campoMinimo()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getAllByText(mensaje).length).toBeGreaterThan(0);
  });
});
