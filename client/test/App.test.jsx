import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../src/api/index.js';
import App from '../src/App.jsx';
import { VERSION_APP } from '../src/compartido/version.js';
import { categoriasDashboard, estancados, reabastecer, rotacion } from './datosDashboard.js';
import { USUARIO_ADMIN } from './datosSesion.js';

vi.mock('../src/api/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    api: {
      dashboardCategorias: vi.fn(),
      dashboardRotacion: vi.fn(),
      dashboardEstancados: vi.fn(),
      dashboardReabastecer: vi.fn(),
      categorias: vi.fn(),
      productos: vi.fn(),
      sesionActual: vi.fn(),
      cerrarSesion: vi.fn(),
    },
  };
});

beforeEach(() => {
  vi.resetAllMocks();
  api.dashboardCategorias.mockResolvedValue(categoriasDashboard);
  api.dashboardRotacion.mockImplementation(async (d) => rotacion(d));
  api.dashboardEstancados.mockImplementation(async (d) => estancados(d));
  api.dashboardReabastecer.mockResolvedValue(reabastecer);
  api.categorias.mockResolvedValue([]);
  api.productos.mockResolvedValue([]);
  api.sesionActual.mockResolvedValue({ usuario: USUARIO_ADMIN });
});

const renderizar = (ruta) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );

describe('rutas', () => {
  it('la página de inicio / muestra el dashboard', async () => {
    renderizar('/');
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
  });

  it('Productos lleva a la lista en /productos', async () => {
    const user = userEvent.setup();
    renderizar('/');
    await user.click(await screen.findByRole('link', { name: 'Productos' }));
    expect(await screen.findByRole('heading', { name: 'Productos' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Productos' })).toHaveClass('active');
  });

  it('el marco muestra "Inventario" en el encabezado y la versión en el pie', () => {
    renderizar('/');
    expect(screen.getByRole('banner')).toHaveTextContent('Inventario');
    expect(screen.getByRole('banner')).not.toHaveTextContent('Inventario de ropa');
    expect(screen.getByRole('contentinfo')).toHaveTextContent(`Inventario © 2026 · v${VERSION_APP}`);
  });

  it('la navegación incluye Dashboard, Productos, Movimientos y Carga masiva', async () => {
    renderizar('/');
    const nav = await screen.findByRole('navigation');
    expect([...nav.querySelectorAll('a')].map((a) => a.textContent)).toEqual([
      'Dashboard',
      'Productos',
      'Movimientos',
      'Carga masiva',
    ]);
  });
});
