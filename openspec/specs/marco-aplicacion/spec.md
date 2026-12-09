# marco-aplicacion Specification

## Purpose

Define el marco común de la interfaz: nombre y título de la aplicación, encabezado con navegación y espacio del usuario, pie con la versión, y su comportamiento en pantallas angostas.

## Requirements

### Requirement: Nombre y título de la aplicación
La aplicación SHALL llamarse "Inventario" en la interfaz. El título de la pestaña del navegador SHALL ser "Inventario" en todas las páginas.

#### Scenario: Título de la pestaña
- **WHEN** el usuario abre cualquier página de la aplicación
- **THEN** la pestaña del navegador muestra "Inventario"

### Requirement: Encabezado fijo con logo y nombre
Todas las páginas SHALL mostrar un encabezado con un logo y el nombre "Inventario". El logo y el nombre SHALL ser un enlace al dashboard (`/`). El encabezado SHALL permanecer visible en la parte superior al desplazar la página.

#### Scenario: Volver al dashboard desde el nombre
- **GIVEN** el usuario está en `/movimientos`
- **WHEN** elige el logo o el nombre "Inventario"
- **THEN** ve el dashboard en `/`

#### Scenario: Encabezado al desplazar
- **GIVEN** una página más alta que la ventana, como la lista de productos con muchas filas
- **WHEN** el usuario se desplaza hacia abajo
- **THEN** el encabezado sigue visible arriba

### Requirement: Navegación con página activa
El encabezado SHALL tener una navegación con Dashboard, Productos, Movimientos y Carga masiva, en ese orden, mostrando solo las secciones que el rol del usuario permite. El enlace de la sección actual SHALL quedar resaltado y marcado como página actual para tecnologías de asistencia. Las subrutas resaltan su sección: `/productos/nuevo` y `/productos/:sku/editar` resaltan Productos. Dashboard se resalta solo en `/`. La pantalla de inicio de sesión SHALL no mostrar navegación.

#### Scenario: Página activa
- **WHEN** el usuario está en `/movimientos`
- **THEN** Movimientos aparece resaltado y es el único enlace marcado como página actual

#### Scenario: Subruta de productos
- **WHEN** el usuario está en `/productos/nuevo`
- **THEN** Productos aparece resaltado y Dashboard no

#### Scenario: Secciones según el rol
- **WHEN** un operador ve el encabezado
- **THEN** la navegación muestra Dashboard, Productos y Movimientos, en ese orden

### Requirement: Espacio para el usuario conectado
El encabezado SHALL reservar, a la derecha de la navegación, un espacio para el usuario conectado. Con sesión, el espacio SHALL mostrar el nombre del usuario, su rol y un botón "Cerrar sesión", que cierra la sesión y lleva al login. Sin sesión, el espacio SHALL estar vacío.

#### Scenario: Sin sesión
- **WHEN** el usuario ve la pantalla de inicio de sesión
- **THEN** el encabezado no muestra nombre de usuario, "Invitado" ni botón de sesión

#### Scenario: Con sesión
- **GIVEN** "luis" es operador y tiene sesión
- **WHEN** abre cualquier página
- **THEN** el encabezado muestra "luis", el rol "operador" y el botón "Cerrar sesión"

#### Scenario: Cerrar sesión
- **GIVEN** "luis" tiene sesión
- **WHEN** elige "Cerrar sesión"
- **THEN** la sesión se invalida en el servidor y la interfaz muestra el login

### Requirement: Pie de página con versión
Todas las páginas SHALL mostrar un pie con el texto "Inventario © 2026" y la versión de la aplicación con el formato "v" seguido del número, por ejemplo "v1.0.0". La versión SHALL ser la declarada en el `package.json` raíz del proyecto al compilar el cliente.

#### Scenario: Pie con la versión
- **GIVEN** el `package.json` raíz declara la versión 1.0.0
- **WHEN** el usuario abre cualquier página
- **THEN** el pie muestra "Inventario © 2026" y "v1.0.0"

### Requirement: Menú hamburguesa en pantallas angostas
En pantallas de 760 px de ancho o menos, la navegación SHALL plegarse detrás de un botón de menú. El botón SHALL tener nombre accesible e indicar si el menú está abierto. Elegir una página SHALL cerrar el menú; Escape SHALL cerrarlo y devolver el foco al botón. En pantallas más anchas la navegación SHALL verse completa, sin botón.

#### Scenario: Abrir y elegir una página
- **GIVEN** una pantalla de 375 px de ancho
- **WHEN** el usuario abre el menú y elige Movimientos
- **THEN** ve la página de movimientos y el menú queda cerrado

#### Scenario: Cerrar con Escape
- **GIVEN** el menú está abierto en una pantalla angosta
- **WHEN** el usuario presiona Escape
- **THEN** el menú se cierra y el foco vuelve al botón del menú

#### Scenario: Pantalla ancha
- **WHEN** el usuario abre la aplicación en una pantalla de 1280 px de ancho
- **THEN** ve los cuatro enlaces de navegación sin botón de menú

### Requirement: Contenido sin desborde horizontal en celular
En pantallas de 360 px de ancho o más, el encabezado, el pie y los formularios SHALL caber sin desplazamiento horizontal de la página. Las tablas más anchas que la pantalla SHALL desplazarse dentro de su propio contenedor.

#### Scenario: Tabla ancha en celular
- **GIVEN** una pantalla de 375 px de ancho
- **WHEN** el usuario abre la lista de productos
- **THEN** la página no tiene desplazamiento horizontal y la tabla se puede desplazar horizontalmente dentro de su contenedor
