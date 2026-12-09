# Tareas

## 1. Línea base

- [x] 1.1 Registrar la línea base:
  - `npm test`: 209 tests del servidor y 43 del cliente.
  - Capturas con Chrome headless a 1280 px de las cinco pantallas (dashboard, productos, nuevo producto, movimientos, cargas) y del dashboard y productos a 375 px. Se guardan en el scratchpad.
  - Usar los datos que ya tiene `inventario`, **sin** `npm run seed -- --reset` (regla de CLAUDE.md). Si la base está vacía, preguntar antes de sembrar.

  Verificar que los tests pasan y que las capturas existen.

## 2. Versión y título

- [x] 2.1 Agregar `"version": "1.0.0"` al `package.json` raíz.
  - En `client/vite.config.js`, leer `../package.json` y definir `__VERSION_APP__` (decisión 3).
  - Crear `client/src/compartido/version.js`, que exporta `VERSION_APP` con un comentario de origen.

  Verificar con un test que `VERSION_APP` es igual a la versión del `package.json` raíz, leída con `fs`, y que `vite build` compila.
- [x] 2.2 Cambiar `<title>` de `client/index.html` a "Inventario". Verificar con un test que lee `index.html` y comprueba el título, y en la captura de la pestaña.

## 3. Componentes de layout

- [x] 3.1 Crear `client/src/compartido/PiePagina.jsx`, con `<footer>` y el texto "Inventario © 2026 · v{VERSION_APP}". Verificar con un test que el `contentinfo` contiene "Inventario © 2026" y `v` más la versión del `package.json` raíz.
- [x] 3.2 Crear `client/src/compartido/Encabezado.jsx` según las decisiones 2, 5, 7 y 8:
  - marca `h1` con el logo SVG (`aria-hidden`) y un `Link` a `/` llamado "Inventario";
  - `nav#navegacion-principal` con los cuatro `NavLink`: Dashboard con `end`, Productos sin `end`;
  - botón "Menú" con `aria-expanded` y `aria-controls`;
  - cierre al navegar, al elegir un enlace y con Escape, devolviendo el foco al botón;
  - contenedor `.encabezado-usuario` que renderiza el prop `usuario` o queda vacío.

  Verificar con tests en `client/test/Layout.test.jsx`:
  - el enlace "Inventario" lleva a `/`;
  - `aria-current="page"` solo en la sección activa, incluido Productos en `/productos/nuevo` y `/productos/CAM-001/editar`, y Dashboard solo en `/`;
  - el botón alterna `aria-expanded`;
  - elegir un enlace cierra el menú;
  - Escape cierra el menú y enfoca el botón;
  - sin `usuario`, el contenedor está vacío; con `usuario`, lo muestra.
- [x] 3.3 Crear `client/src/compartido/Layout.jsx` (encabezado, `main.contenido` y pie) y cambiar `App.jsx` a `<Layout><Routes>…</Routes></Layout>`, con las mismas rutas. Verificar que `App.test.jsx` pasa sin cambios en sus aserciones, y con un test de `App` que el banner muestra "Inventario" y el pie la versión.
- [x] 3.4 Agregar a `client/test/arquitectura.test.js` la regla "`compartido/` no importa `features/` ni `api/`" (decisión 11). Verificar que pasa, y que falla si se agrega a propósito un import de una feature en `Layout.jsx`; probarlo y revertirlo.

## 4. Estilos y diseño adaptable

- [x] 4.1 Reorganizar `client/src/estilos.css` con variables de diseño en `:root` (decisión 9) y aplicarlas a las reglas existentes:
  - estilos del encabezado sticky de ancho completo con franja centrada, `scroll-padding-top` y orden de `z-index` (decisión 6);
  - estilos del pie;
  - `:focus-visible`;
  - la paleta `.grafico` sin cambios.

  Verificar que los colores de texto y acento tienen contraste ≥ 4.5:1 sobre su fondo, calculado con un guion en el scratchpad, y en capturas a 1280 px que las cinco pantallas conservan su contenido.
- [x] 4.2 Agregar la media query de 760 px para el menú: botón visible, nav oculta salvo con `.menu-abierto` y nav vertical bajo la franja. Sobre 760 px, el botón oculto. Verificar con capturas a 375 px (menú cerrado y abierto) y a 1280 px (sin botón).
- [x] 4.3 Envolver las cinco tablas de las features en `<div className="tabla-contenedor">` con `overflow-x: auto` (decisión 10). Verificar:
  - los tests de las features pasan sin cambios en sus aserciones;
  - en Chrome headless a 375 px, `document.documentElement.scrollWidth <= innerWidth` en dashboard, productos, nuevo producto, movimientos y cargas.

## 5. Documentación

- [x] 5.1 Actualizar `docs/arquitectura.md`:
  - el árbol del frontend con `Layout.jsx`, `Encabezado.jsx`, `PiePagina.jsx` y `version.js` en `compartido/`;
  - la regla nueva de `compartido/`;
  - cómo el login pasará el usuario al `Layout`;
  - dónde se cambia la versión.

  Verificar que los archivos y las reglas mencionados existen y coinciden con el código y con `arquitectura.test.js`.

## 6. Verificación final

- [x] 6.1 Verificación final:
  - `npm test` pasa con los tests de la línea base más los nuevos;
  - `git diff -U0 HEAD -- client/test server/test | grep -E '^-.*expect\('` no muestra aserciones existentes cambiadas;
  - `git diff --stat HEAD -- server` está vacío (sin cambios en API ni base);
  - `vite build` compila;
  - las capturas a 1280 y 375 px comparadas con la línea base muestran solo cambios de estilo y el marco nuevo;
  - `openspec validate layout-inventario --strict` sin errores.

## Workflow follow-up

- Revisar las capturas, hacer commit cuando el usuario lo pida y archivar el cambio con `/openspec-archive-change layout-inventario`.
