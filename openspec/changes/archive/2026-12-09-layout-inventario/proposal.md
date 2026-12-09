# Propuesta: layout-inventario

## Why

La interfaz tiene un encabezado mínimo ("Inventario de ropa" y cuatro enlaces), sin pie de página ni versión visible, y en un celular la navegación y las tablas se desbordan. Además, el próximo cambio agregará login y necesita un lugar fijo en el encabezado para mostrar al usuario conectado. Conviene darle a la aplicación un marco propio con el nombre "Inventario" antes de construir encima.

## What Changes

- **Nombre del proyecto "Inventario"** en el encabezado, en el título de la pestaña del navegador (`<title>`) y en el pie. Reemplaza "Inventario de ropa" en la interfaz.
- **Encabezado fijo** arriba al desplazar la página, con:
  - logo (ícono SVG en línea) y nombre "Inventario", que llevan al dashboard;
  - navegación Dashboard, Productos, Movimientos y Carga masiva, con la página activa resaltada (también en subrutas como `/productos/nuevo`);
  - a la derecha, un espacio reservado para el usuario conectado. Hoy queda vacío; el layout acepta un usuario opcional para que el login lo llene sin rehacer el encabezado.
- **Pie de página** con "Inventario © 2026" y la versión de la aplicación, por ejemplo "v1.0.0".
- **Versión de la aplicación:** se agrega `"version": "1.0.0"` al `package.json` raíz y Vite la inyecta en el cliente al compilar. No se pide al servidor.
- **Diseño adaptable a celular:** bajo 760 px la navegación se pliega en un menú hamburguesa accesible, que se cierra al elegir una página. Las tablas se desplazan en horizontal en lugar de desbordar la página.
- **Ajuste visual coherente:** paleta, tipografía, espaciado y estados de foco unificados, aplicados a tablas, botones, formularios y tarjetas existentes. No cambian el contenido, los textos ni el comportamiento de las páginas.
- **Componentes de layout en `client/src/compartido/`**, según `docs/arquitectura.md`. `App.jsx` solo arma el layout y las rutas.

Fuera de alcance:
- **Sin cambios en la API ni en la base de datos.** El servidor no se toca.
- **Sin login ni modo oscuro.**
- **Sin cambios en el contenido de las pantallas** ni en el título del README.

## Capabilities

### New Capabilities
- `marco-aplicacion`: el marco común de la interfaz. Cubre el nombre y el título de la aplicación, el encabezado fijo con la navegación y la página activa, el espacio del usuario, el pie con la versión y el comportamiento en pantallas angostas.

### Modified Capabilities
Ninguna. La navegación sigue incluyendo Dashboard, Productos, Movimientos y Carga masiva, como exige `dashboard-inventario`, y ningún otro requisito cambia.

## Impact

- **Cliente:**
  - Nuevos `client/src/compartido/Layout.jsx`, `Encabezado.jsx` y `PiePagina.jsx`.
  - Cambian `App.jsx`, `estilos.css`, `index.html` (título), `vite.config.js` (define de la versión) y los tests de cliente: `App.test.jsx` y uno nuevo del layout.
- **Raíz:** `package.json` gana `"version": "1.0.0"`.
- **Docs:** `docs/arquitectura.md` lista los componentes de layout en `compartido/`.
- **Sin dependencias nuevas.** El menú y el ícono se hacen con React y CSS.
- **Servidor, API, migraciones y datos:** sin cambios.
