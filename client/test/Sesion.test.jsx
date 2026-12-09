// Sesión en la interfaz: login, vencimiento, cierre y lo que ve cada rol.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ErrorApi } from '../src/api/index.js';
import { pedir } from '../src/api/cliente.js';
import App from '../src/App.jsx';
import Layout from '../src/compartido/Layout.jsx';
import { camisa, zapato } from './datos.js';
import { categoriasDashboard, estancados, reabastecer, rotacion } from './datosDashboard.js';
import { USUARIO_ADMIN, USUARIO_OPERADOR } from './datosSesion.js';

vi.mock('../src/api/index.js', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    api: {
      sesionActual: vi.fn(),
      iniciarSesion: vi.fn(),
      cerrarSesion: vi.fn(),
      dashboardCategorias: vi.fn(),
      dashboardRotacion: vi.fn(),
      dashboardEstancados: vi.fn(),
      dashboardReabastecer: vi.fn(),
      categorias: vi.fn(),
      productos: vi.fn(),
      producto: vi.fn(),
      movimientos: vi.fn(),
    },
  };
});

const sinSesion = () => new ErrorApi(401, 'NO_AUTENTICADO', 'Inicia sesión para continuar');

beforeEach(() => {
  vi.resetAllMocks();
  api.dashboardCategorias.mockResolvedValue(categoriasDashboard);
  api.dashboardRotacion.mockImplementation(async (d) => rotacion(d));
  api.dashboardEstancados.mockImplementation(async (d) => estancados(d));
  api.dashboardReabastecer.mockResolvedValue(reabastecer);
  api.categorias.mockResolvedValue([]);
  api.productos.mockResolvedValue([camisa, zapato]);
  api.producto.mockImplementation(async (sku) => [camisa, zapato].find((p) => p.sku === sku));
  api.movimientos.mockResolvedValue([]);
  api.cerrarSesion.mockResolvedValue(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const renderizar = (ruta) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );

const conSesion = (usuario, ruta = '/') => {
  api.sesionActual.mockResolvedValue({ usuario });
  return renderizar(ruta);
};

describe('login', () => {
  it('sin sesión, /movimientos muestra el login sin navegación y tras entrar muestra Movimientos', async () => {
    const user = userEvent.setup();
    api.sesionActual.mockRejectedValue(sinSesion());
    api.iniciarSesion.mockResolvedValue({ usuario: USUARIO_OPERADOR });
    renderizar('/movimientos');

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Menú' })).not.toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent('Inventario');

    await user.type(screen.getByLabelText('Usuario'), 'luis');
    await user.type(screen.getByLabelText('Contraseña'), 'clave-de-luis');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(api.iniciarSesion).toHaveBeenCalledWith('luis', 'clave-de-luis');
    expect(await screen.findByRole('heading', { name: 'Movimientos' })).toBeInTheDocument();
    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });

  it('un error de credenciales conserva el usuario escrito y vacía la contraseña', async () => {
    const user = userEvent.setup();
    api.sesionActual.mockRejectedValue(sinSesion());
    api.iniciarSesion.mockRejectedValue(new ErrorApi(401, 'CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos'));
    renderizar('/');

    await user.type(await screen.findByLabelText('Usuario'), 'luis');
    await user.type(screen.getByLabelText('Contraseña'), 'mala');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Usuario o contraseña incorrectos')).toBeInTheDocument();
    expect(screen.getByLabelText('Usuario')).toHaveValue('luis');
    expect(screen.getByLabelText('Contraseña')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled();
  });

  it('sin usuario o contraseña no llama a la API', async () => {
    const user = userEvent.setup();
    api.sesionActual.mockRejectedValue(sinSesion());
    renderizar('/');
    await user.click(await screen.findByRole('button', { name: 'Entrar' }));
    expect(screen.getByText('Indica usuario y contraseña')).toBeInTheDocument();
    expect(api.iniciarSesion).not.toHaveBeenCalled();
  });

  it('los campos tienen autocompletado de usuario y contraseña', async () => {
    api.sesionActual.mockRejectedValue(sinSesion());
    renderizar('/');
    expect(await screen.findByLabelText('Usuario')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('autocomplete', 'current-password');
  });
});

describe('sesión iniciada', () => {
  it('el encabezado muestra nombre, rol y el botón Cerrar sesión', async () => {
    conSesion(USUARIO_ADMIN);
    // Mientras carga la sesión hay otro encabezado (vacío): esperar al definitivo.
    await waitFor(() => expect(screen.getByTestId('espacio-usuario')).toHaveTextContent('ana'));
    const espacio = screen.getByTestId('espacio-usuario');
    expect(espacio).toHaveTextContent('admin');
    expect(within(espacio).getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
  });

  it('"Cerrar sesión" llama a la API y vuelve al login', async () => {
    const user = userEvent.setup();
    conSesion(USUARIO_ADMIN);
    await user.click(await screen.findByRole('button', { name: 'Cerrar sesión' }));
    expect(api.cerrarSesion).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.queryByText('Tu sesión venció. Vuelve a iniciar sesión.')).not.toBeInTheDocument();
  });

  it('un 401 posterior muestra el login con el aviso de sesión vencida', async () => {
    conSesion(USUARIO_ADMIN);
    await screen.findByRole('navigation');
    // Cualquier petición posterior de la capa api que reciba 401.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 401, json: async () => ({ error: { codigo: 'NO_AUTENTICADO', mensaje: 'x' } }) })),
    );
    await expect(pedir('/productos')).rejects.toMatchObject({ status: 401 });
    expect(await screen.findByText('Tu sesión venció. Vuelve a iniciar sesión.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('si la API no responde, el login muestra el error', async () => {
    api.sesionActual.mockRejectedValue(new ErrorApi(0, 'SIN_CONEXION', 'No se pudo conectar con el servidor'));
    renderizar('/');
    expect(await screen.findByText('No se pudo conectar con el servidor')).toBeInTheDocument();
  });
});

describe('lo que ve cada rol', () => {
  const enlacesNav = async () => [...(await screen.findByRole('navigation')).querySelectorAll('a')].map((a) => a.textContent);

  it('el operador no ve Carga masiva en la navegación', async () => {
    conSesion(USUARIO_OPERADOR);
    expect(await enlacesNav()).toEqual(['Dashboard', 'Productos', 'Movimientos']);
  });

  it('el admin ve las cuatro secciones', async () => {
    conSesion(USUARIO_ADMIN);
    expect(await enlacesNav()).toEqual(['Dashboard', 'Productos', 'Movimientos', 'Carga masiva']);
  });

  it('el operador no ve Nuevo, Editar ni Eliminar en productos, pero sí Movimientos', async () => {
    conSesion(USUARIO_OPERADOR, '/productos');
    await screen.findByText('CAM-001');
    expect(screen.queryByRole('link', { name: 'Nuevo producto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Movimientos' }).length).toBeGreaterThan(0);
  });

  it('el admin ve Nuevo, Editar y Eliminar', async () => {
    conSesion(USUARIO_ADMIN, '/productos');
    await screen.findByText('CAM-001');
    expect(screen.getByRole('link', { name: 'Nuevo producto' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Editar' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Eliminar' })).toHaveLength(2);
  });

  it.each(['/cargas', '/productos/nuevo', '/productos/CAM-001/editar'])('el operador en %s ve el aviso de permiso', async (ruta) => {
    conSesion(USUARIO_OPERADOR, ruta);
    expect(await screen.findByText('No tienes permiso para ver esta página.')).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('el admin en /cargas ve la carga masiva', async () => {
    conSesion(USUARIO_ADMIN, '/cargas');
    expect(await screen.findByRole('heading', { name: 'Carga masiva' })).toBeInTheDocument();
    expect(screen.queryByText('No tienes permiso para ver esta página.')).not.toBeInTheDocument();
  });

  it('el historial muestra el autor y "—" si no tiene', async () => {
    const user = userEvent.setup();
    api.movimientos.mockResolvedValue([
      { id: 2, tipo: 'salida', cantidad: 2, fecha: '2026-12-08', usuario: 'luis' },
      { id: 1, tipo: 'entrada', cantidad: 10, fecha: '2026-12-01', usuario: null },
    ]);
    conSesion(USUARIO_OPERADOR, '/movimientos');
    await screen.findByRole('option', { name: /CAM-001/ });
    await user.selectOptions(screen.getByLabelText('Producto (SKU)'), 'CAM-001');
    const tabla = await screen.findByRole('table', { name: 'Historial de movimientos' });
    expect(within(tabla).getByRole('columnheader', { name: 'Usuario' })).toBeInTheDocument();
    const filas = within(tabla).getAllByRole('row').slice(1);
    expect(filas.map((f) => within(f).getAllByRole('cell').at(-1).textContent)).toEqual(['luis', '—']);
  });
});

describe('Layout sinNavegacion', () => {
  it('oculta el menú y la navegación pero mantiene la marca y el pie', () => {
    render(
      <MemoryRouter>
        <Layout sinNavegacion>
          <p>contenido</p>
        </Layout>
      </MemoryRouter>,
    );
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Menú' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Inventario/ })).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });
});
