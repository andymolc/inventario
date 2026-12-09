# Spec Delta

## MODIFIED Requirements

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
