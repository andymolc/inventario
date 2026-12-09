import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import Layout from '../src/compartido/Layout.jsx';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const versionRaiz = JSON.parse(readFileSync(resolve(RAIZ, 'package.json'), 'utf8')).version;

function Ruta() {
  return <p data-testid="ruta">{useLocation().pathname}</p>;
}

const renderizar = (ruta = '/', props = {}) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Layout {...props}>
        <Routes>
          <Route path="*" element={<Ruta />} />
        </Routes>
      </Layout>
    </MemoryRouter>,
  );

const navegacion = () => screen.getByRole('navigation', { name: 'Principal' });
const botonMenu = () => screen.getByRole('button', { name: 'Menú' });
const actuales = () =>
  within(navegacion())
    .getAllByRole('link')
    .filter((a) => a.getAttribute('aria-current') === 'page')
    .map((a) => a.textContent);

describe('encabezado', () => {
  it('el logo y el nombre "Inventario" llevan al dashboard', async () => {
    const user = userEvent.setup();
    renderizar('/movimientos');
    const banner = screen.getByRole('banner');
    const marca = within(banner).getByRole('link', { name: 'Inventario' });
    expect(within(banner).getByRole('heading', { level: 1 })).toHaveTextContent('Inventario');
    await user.click(marca);
    expect(screen.getByTestId('ruta')).toHaveTextContent(/^\/$/);
  });

  it('la navegación tiene Dashboard, Productos, Movimientos y Carga masiva en ese orden', () => {
    renderizar('/');
    expect(within(navegacion()).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Dashboard',
      'Productos',
      'Movimientos',
      'Carga masiva',
    ]);
  });

  it.each([
    ['/', ['Dashboard']],
    ['/productos', ['Productos']],
    ['/productos/nuevo', ['Productos']],
    ['/productos/CAM-001/editar', ['Productos']],
    ['/movimientos', ['Movimientos']],
    ['/cargas', ['Carga masiva']],
    ['/no-existe', []],
  ])('en %s la página actual es %j', (ruta, esperadas) => {
    renderizar(ruta);
    expect(actuales()).toEqual(esperadas);
    for (const texto of esperadas) {
      expect(within(navegacion()).getByRole('link', { name: texto })).toHaveClass('active');
    }
  });
});

describe('menú en pantallas angostas', () => {
  it('el botón alterna el menú e indica si está abierto', async () => {
    const user = userEvent.setup();
    renderizar('/');
    expect(botonMenu()).toHaveAttribute('aria-expanded', 'false');
    expect(botonMenu()).toHaveAttribute('aria-controls', 'navegacion-principal');
    expect(navegacion()).toHaveAttribute('id', 'navegacion-principal');

    await user.click(botonMenu());
    expect(botonMenu()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('banner')).toHaveClass('menu-abierto');

    await user.click(botonMenu());
    expect(botonMenu()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('banner')).not.toHaveClass('menu-abierto');
  });

  it('elegir una página navega y cierra el menú', async () => {
    const user = userEvent.setup();
    renderizar('/');
    await user.click(botonMenu());
    await user.click(within(navegacion()).getByRole('link', { name: 'Movimientos' }));
    expect(screen.getByTestId('ruta')).toHaveTextContent('/movimientos');
    expect(botonMenu()).toHaveAttribute('aria-expanded', 'false');
  });

  it('elegir la página actual también cierra el menú', async () => {
    const user = userEvent.setup();
    renderizar('/cargas');
    await user.click(botonMenu());
    await user.click(within(navegacion()).getByRole('link', { name: 'Carga masiva' }));
    expect(botonMenu()).toHaveAttribute('aria-expanded', 'false');
  });

  it('Escape cierra el menú y devuelve el foco al botón', async () => {
    const user = userEvent.setup();
    renderizar('/');
    await user.click(botonMenu());
    await user.tab();
    expect(botonMenu()).not.toHaveFocus();
    await user.keyboard('{Escape}');
    expect(botonMenu()).toHaveAttribute('aria-expanded', 'false');
    expect(botonMenu()).toHaveFocus();
  });
});

describe('espacio del usuario', () => {
  it('sin sesión queda vacío', () => {
    renderizar('/');
    const espacio = screen.getByTestId('espacio-usuario');
    expect(espacio).toBeEmptyDOMElement();
    expect(within(screen.getByRole('banner')).queryByText(/invitado|sesión/i)).not.toBeInTheDocument();
  });

  it('muestra el usuario que recibe', () => {
    renderizar('/', { usuario: <span>Ana Pérez</span> });
    expect(screen.getByTestId('espacio-usuario')).toHaveTextContent('Ana Pérez');
  });
});

describe('pie de página', () => {
  it('muestra "Inventario © 2026" y la versión del package.json raíz', () => {
    renderizar('/');
    const pie = screen.getByRole('contentinfo');
    expect(pie).toHaveTextContent('Inventario © 2026');
    expect(pie).toHaveTextContent(`v${versionRaiz}`);
  });
});
