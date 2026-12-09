# control-acceso Specification

## Purpose

Decide qué puede hacer cada usuario según su rol: protege las rutas de la API con 401 y 403 y adapta la interfaz para ocultar o bloquear lo que el rol no permite.

## Requirements

### Requirement: Roles y permisos
El sistema SHALL tener dos roles:
- `admin` puede hacer todo.
- `operador` SHALL poder consultar categorías, productos e historial de movimientos, registrar movimientos y ver el dashboard.

El operador SHALL no poder crear, editar ni eliminar productos, ni usar la carga masiva (plantilla, vista previa y aplicación).

#### Scenario: Operador registra un movimiento
- **GIVEN** "luis" es operador y tiene sesión
- **WHEN** registra una salida de 2 unidades de "CAM-001"
- **THEN** el movimiento se registra

#### Scenario: Operador intenta eliminar un producto
- **GIVEN** "luis" es operador y tiene sesión
- **WHEN** pide eliminar el producto "CAM-001"
- **THEN** recibe 403 y el producto sigue existiendo

#### Scenario: Admin puede todo
- **GIVEN** "ana" es admin y tiene sesión
- **WHEN** crea, edita o elimina productos, registra movimientos, ve el dashboard o aplica una carga masiva
- **THEN** cada operación se atiende normalmente

### Requirement: Rutas de la API protegidas
Todas las rutas bajo `/api` SHALL exigir una sesión válida, excepto el inicio de sesión (`POST /api/sesion`). Sin sesión, o con una sesión vencida o cerrada, SHALL responder 401 con código `NO_AUTENTICADO`. Con sesión pero sin permiso para la operación, SHALL responder 403 con código `SIN_PERMISO`. El permiso SHALL comprobarse antes de validar el cuerpo de la petición.

#### Scenario: Sin sesión
- **WHEN** alguien pide `GET /api/productos` sin cookie de sesión
- **THEN** recibe 401 `NO_AUTENTICADO`

#### Scenario: Salud también protegida
- **WHEN** alguien pide `GET /api/salud` sin sesión
- **THEN** recibe 401 `NO_AUTENTICADO`

#### Scenario: Sin permiso
- **GIVEN** "luis" es operador y tiene sesión
- **WHEN** pide `POST /api/cargas/vista-previa`, aunque sea sin archivo
- **THEN** recibe 403 `SIN_PERMISO` y no un error de validación

#### Scenario: Ruta inexistente sin sesión
- **WHEN** alguien pide `GET /api/no-existe` sin sesión
- **THEN** recibe 401, sin revelar qué rutas existen

### Requirement: Permisos en la sesión
La sesión SHALL incluir la lista de permisos del usuario. La interfaz SHALL usar esa lista para decidir qué mostrar, de modo que las reglas de permisos se definan en un solo lugar del servidor.

#### Scenario: Permisos del operador
- **WHEN** el operador "luis" consulta su sesión
- **THEN** la lista de permisos incluye registrar movimientos y ver el dashboard, y no incluye editar productos ni cargas masivas

### Requirement: Interfaz según el rol
La interfaz SHALL ocultar las acciones que el rol no permite:
- "Carga masiva" en la navegación;
- "Nuevo producto", "Editar" y "Eliminar" en la lista de productos.

Si el usuario abre por URL una pantalla que su rol no permite (`/cargas`, `/productos/nuevo` o `/productos/:sku/editar`), SHALL ver el aviso "No tienes permiso para ver esta página" en lugar de la pantalla.

#### Scenario: Navegación del operador
- **GIVEN** "luis" es operador y tiene sesión
- **WHEN** abre la aplicación
- **THEN** la navegación muestra Dashboard, Productos y Movimientos, y no Carga masiva

#### Scenario: Lista de productos del operador
- **GIVEN** "luis" es operador
- **WHEN** abre `/productos`
- **THEN** ve la lista con el enlace "Movimientos" de cada producto, sin "Nuevo producto", "Editar" ni "Eliminar"

#### Scenario: Pantalla no permitida por URL
- **GIVEN** "luis" es operador
- **WHEN** abre `/cargas` escribiendo la dirección
- **THEN** ve "No tienes permiso para ver esta página" y no el formulario de carga

#### Scenario: Interfaz del admin
- **GIVEN** "ana" es admin
- **WHEN** abre `/productos`
- **THEN** ve "Nuevo producto", "Editar" y "Eliminar", y la navegación incluye Carga masiva
