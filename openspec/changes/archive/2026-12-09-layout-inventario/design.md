# Diseño: layout-inventario

## Context

- **Marco actual.** `client/src/App.jsx` contiene el marco: un `<header>` con `<h1>Inventario de ropa</h1>` y cuatro `NavLink`, y un `<main>` con las rutas, todo dentro de `.app` (máximo 1100 px).
  - Productos usa `end`, así que en `/productos/nuevo` no queda resaltado.
  - No hay pie de página.
  - `index.html` tiene `<title>Inventario de ropa</title>`.
- **Estilos.** Todos están en `client/src/estilos.css`, unas 440 líneas con variables `--borde`, `--acento`, `--peligro` y `--exito`.
  - Hay una sola media query (760 px) para `.dos-columnas`.
  - El gráfico del dashboard tiene su propia paleta validada (`--serie-1` y otras), definida en `.grafico`.
- **Arquitectura del cliente.** `docs/arquitectura.md` organiza el cliente en `api/`, `compartido/` y `features/`. `client/test/arquitectura.test.js` hace cumplir que solo `api/` habla con el servidor y que las features no se importan entre sí.
- **Versión.** Ningún `package.json` tiene campo `version`. Se agrega `"version": "1.0.0"` al raíz (`inventario`), por decisión del usuario.
- **Tests de rutas.** `App.test.jsx` comprueba que la navegación tiene exactamente los cuatro enlaces y que el activo tiene la clase `active`. Los tests corren en jsdom, que no aplica media queries.

## Goals / Non-Goals

**Goals:**
- Un marco reutilizable en `compartido/` que el login pueda extender pasando un usuario, sin tocar el encabezado.
- Mantener verdes todos los tests existentes. Solo cambian las expectativas que dependen del nombre "Inventario de ropa", y hoy ninguna lo hace.
- Que la página no tenga desplazamiento horizontal en un celular de 360 px o más.

**Non-Goals:**
- **Sin librería de componentes ni de íconos**, y sin CSS-in-JS ni preprocesador.
- **Sin modo oscuro.**
- **La paleta del gráfico del dashboard no cambia.** Está validada para daltonismo y contraste; el marco usa la suya alrededor.
- **Sin títulos de pestaña por página.** La spec pide "Inventario" en todas.

## Decisions

### 1. Tres componentes en `compartido/`

- **`Layout.jsx`** recibe `usuario` (opcional, cualquier nodo React) y `children`. Renderiza `<Encabezado usuario={usuario} />`, `<main className="contenido">{children}</main>` y `<PiePagina />`.
- **`Encabezado.jsx`** contiene la marca, la navegación, el botón de menú y el espacio del usuario.
- **`PiePagina.jsx`** muestra "Inventario © 2026 · v{versión}".

`App.jsx` queda como `<Layout><Routes>…</Routes></Layout>`, y `main.jsx` no cambia.

*Alternativa:* dejar el marco en `App.jsx`. Se descarta porque el login necesita reutilizarlo (por ejemplo, una página de acceso con pie pero sin navegación), y la arquitectura pide que lo compartido viva en `compartido/`.

### 2. El usuario como "slot"

`usuario` es un nodo, no un objeto `{nombre}`. Así el login decide qué mostrar (nombre, avatar, botón de salir) sin cambiar `Encabezado`. Hoy `App` no lo pasa y el contenedor `.encabezado-usuario` se renderiza vacío: ocupa su lugar en la grilla y no tiene texto, como pide la spec.

### 3. Versión inyectada por Vite con `define`

`vite.config.js` lee `../package.json` con `fs` y define `__VERSION_APP__: JSON.stringify(version)`. `compartido/version.js` exporta `VERSION_APP = __VERSION_APP__`, para que el global aparezca en un solo lugar. Vitest usa la misma configuración, así que los tests ven la misma versión. El test compara con la versión leída del `package.json` raíz, no con un literal, para no romperse en cada versión.

*Alternativas descartadas:*
- **Importar el JSON desde el cliente.** Metería en el bundle todo el `package.json` (workspaces, scripts, overrides) y haría que `src/` importe fuera de `client/`.
- **Un endpoint en el servidor.** La spec prohíbe tocar la API.
- **Una variable `VITE_*` en `.env`.** Habría que mantenerla a mano en paralelo con el `package.json`.

### 4. Año fijo "2026"

El texto del pie es literal, como lo pidió el usuario. Calcularlo con la fecha actual cambiaría solo el 1 de enero sin que nadie lo decida, y haría que el test dependa del reloj.

### 5. `NavLink` para la página activa

React Router ya pone `class="active"` y `aria-current="page"` al enlace activo.
- Dashboard conserva `end`, para resaltarse solo en `/`.
- Productos pierde `end`, para resaltarse también en `/productos/nuevo` y `/productos/:sku/editar`.
- Movimientos y Carga masiva no tienen subrutas.

El resaltado visual combina subrayado de 3 px, peso 600 y fondo suave, así que no depende solo del color.

### 6. Encabezado fijo con `position: sticky`

El encabezado ocupa todo el ancho, con `position: sticky; top: 0` y un `z-index` por encima del tooltip del gráfico. Por dentro tiene una franja centrada del mismo ancho máximo que el contenido (1100 px).
- `html { scroll-padding-top: <alto del encabezado> }` evita que el foco del teclado o un ancla queden tapados.
- *Alternativa:* `position: fixed`. Se descarta porque obliga a compensar el alto con un `padding-top` en el cuerpo, que se desajusta cuando el encabezado cambia de alto en el celular.

### 7. Menú hamburguesa

`Encabezado` guarda `abierto` en su estado. El botón tiene:
- `aria-expanded={abierto}`;
- `aria-controls="navegacion-principal"`;
- el nombre accesible "Menú";
- un ícono SVG de tres líneas con `aria-hidden`.

El menú se cierra de cuatro formas:
- **Al navegar:** un `useEffect` sobre `location.pathname`. Cubre también el clic en la página que ya está activa, porque el `onClick` de cada enlace llama a `setAbierto(false)`.
- **Con Escape:** un `keydown` en el documento mientras está abierto cierra el menú y devuelve el foco al botón (con una `ref`).
- **Al pasar a pantalla ancha.**
- **Con el mismo botón.**

Visibilidad:
- Bajo 760 px, el CSS oculta la `<nav>` (`display: none`) salvo cuando el encabezado tiene la clase `menu-abierto`. Entonces la muestra como lista vertical bajo la franja.
- Sobre 760 px, el botón se oculta y la nav siempre se ve.

Los enlaces siempre están en el DOM, así que el test actual que lista los enlaces de `navigation` sigue valiendo. En jsdom no hay media queries, por eso los tests del menú comprueban `aria-expanded`, la clase y el foco, no la visibilidad. La visibilidad real se comprueba con capturas a 375 y 1280 px.

*Alternativa:* `<details>/<summary>`. Se descarta porque no cierra el menú al navegar ni con Escape sin JS adicional, y su semántica de "disclosure" no se anuncia como menú de navegación de forma consistente.

### 8. Marca y encabezado de nivel 1

La marca es `<h1 className="marca"><Link to="/">{logo}Inventario</Link></h1>`.
- Así se conserva la estructura de encabezados actual: un `h1` en el marco y un `h2` en cada página.
- El logo es un SVG en línea con `aria-hidden` (una caja con una etiqueta), así que el nombre accesible del enlace es "Inventario".

### 9. Ajuste visual con variables CSS

`:root` define variables de diseño:
- superficie, fondo, texto primario y secundario, borde, acento, peligro y éxito;
- radios 6/8 px y una escala de espaciado;
- sombra suave y anillo de foco.

Las reglas existentes pasan a usarlas. Se agregan:
- `:focus-visible` con anillo de 2 px de contraste suficiente en enlaces, botones y campos;
- cabeceras de tabla con mejor contraste;
- filas con `hover` sutil;
- botones secundarios coherentes.

Textos, estructura y comportamiento de las páginas no cambian. Los colores de texto y de acento cumplen un contraste de 4.5:1 sobre sus fondos; se verifica con el cálculo de contraste al elegirlos.

### 10. Tablas desplazables

Cada `<table>` de las features (cinco) se envuelve en `<div className="tabla-contenedor">` con `overflow-x: auto`.

*Alternativa:* `table { display: block; overflow-x: auto }` solo con CSS. Se descarta porque en Safari y VoiceOver un `display` distinto de `table` hace perder el rol de tabla.

El envoltorio es solo de presentación. Los tests buscan las tablas por rol y siguen igual.

### 11. Regla de arquitectura nueva

`client/test/arquitectura.test.js` agrega una regla: `compartido/` no importa `features/` ni `api/`. Así los componentes de layout siguen siendo genéricos. `docs/arquitectura.md` lo documenta junto a los nuevos archivos.

## Risks / Trade-offs

- **[El encabezado fijo resta alto útil en celular]** → Bajo 760 px la franja mide unos 56 px y el menú plegado no ocupa espacio. Desplegado, se cierra al navegar.
- **[Las media queries no se prueban en jsdom]** → Los tests cubren el estado (`aria-expanded`, foco, cierre). La visibilidad y el desborde se verifican con capturas de Chrome headless a 375 y 1280 px, comprobando que `document.documentElement.scrollWidth <= innerWidth` en cada página.
- **[`define` con un global sin declarar puede confundir a lectores y linters]** → Se usa en un solo archivo (`compartido/version.js`), con un comentario que dice de dónde sale.
- **[Cambiar estilos globales puede alterar páginas existentes sin querer]** → Antes y después se toman capturas de las cinco pantallas (dashboard, productos, nuevo producto, movimientos, cargas) a 1280 px. Se revisan las diferencias: deben ser solo de estilo, nunca de contenido.
- **[El tooltip del gráfico o los avisos podrían quedar bajo el encabezado sticky]** → Se define un orden de `z-index` (encabezado por encima del contenido) y se revisa en las capturas al pasar el mouse por una barra.

## Migration Plan

Es solo frontend, y el despliegue es el mismo build de Vite. Para revertir basta con deshacer el commit; no hay datos ni API involucrados. Para una versión nueva se edita `version` en el `package.json` raíz, o se usa `npm version <tipo> --no-git-tag-version` en la raíz.
