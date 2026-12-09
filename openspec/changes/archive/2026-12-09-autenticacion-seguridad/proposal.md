# Propuesta: autenticacion-seguridad

## Why

Hoy cualquiera que llegue a la API o a la interfaz puede crear, borrar y mover stock sin identificarse, y no queda registro de quién hizo cada movimiento. Antes de usar el sistema con más de una persona hacen falta cuentas, roles que limiten lo que puede hacer un operador, trazabilidad de los movimientos y una base mínima de seguridad en la API.

## What Changes

**Cuentas y sesión**

- **Login con usuario y contraseña.**
  - Las contraseñas se guardan con hash argon2id; nunca en texto plano.
  - Ante un fallo, un mensaje genérico que no revela si el usuario existe.
- **Sesión en el servidor** con cookie `httpOnly`, `SameSite=Strict` y `Secure` en producción.
  - Vence a las 8 horas del login (expiración absoluta).
  - Cerrar sesión la invalida en el servidor.
- **Cuentas creadas por consola, sin contraseñas por defecto en el código.**
  - `npm run crear-admin` pide usuario y contraseña.
  - `npm run crear-usuario` pide además el rol (`admin` u `operador`).

**Roles y permisos**

- **admin** puede todo.
- **operador** puede:
  - consultar categorías, productos e historial;
  - registrar movimientos;
  - ver el dashboard.

  **No puede** crear, editar ni eliminar productos, ni usar la carga masiva (tampoco la plantilla).

**Protección de la API**

- **BREAKING:** todas las rutas `/api` exigen sesión, excepto `POST /api/sesion` (login). Incluye `/api/salud`.
- **401 `NO_AUTENTICADO`** sin sesión válida y **403 `SIN_PERMISO`** cuando el rol no alcanza.

**Interfaz**

- **Pantalla de login.** Sin sesión, cualquier ruta muestra el login; al entrar, el usuario vuelve a la ruta que pidió.
- **Encabezado:** muestra el usuario conectado con su rol y un botón "Cerrar sesión". Lo hace a través del espacio que ya reserva el `Layout` (`usuario={…}`).
- **Lo que el rol no permite se oculta:**
  - "Carga masiva" en la navegación;
  - "Nuevo producto", "Editar" y "Eliminar" en la lista de productos.

  Si se entra por URL a una de esas pantallas, se ve un aviso de "sin permiso".
- **Sesión vencida.** Si la sesión vence mientras se usa la aplicación, se vuelve al login.

**Trazabilidad**

- **Autor de cada movimiento:** se guarda el usuario que lo registró, tanto en el registro individual como en la carga masiva.
- **Historial:** la API y la pantalla muestran el autor. Los movimientos anteriores a este cambio y los de los datos de ejemplo no tienen autor y se muestran como "—".

**Seguridad mínima**

- `helmet` en la API.
- **Límite de intentos de login:** 5 fallos por usuario e IP cada 15 minutos; al superarlo, 429 `DEMASIADOS_INTENTOS`.
- **Límites de tamaño:**
  - JSON de 100 KB por defecto, salvo la aplicación de una carga masiva (5 MB, como hoy);
  - subidas de 2 MB y un solo archivo, como hoy, más límites para los campos del formulario.
- **Errores sin detalles internos:** sin trazas, SQL ni nombres de restricciones de la base.

**Documentación**

- `docs/seguridad.md` (nuevo) describe lo implementado y lo pendiente para producción: HTTPS, backups, recuperación de contraseña, gestión y baja de usuarios, límites compartidos entre instancias y otros.
- `docs/arquitectura.md` se actualiza con las piezas nuevas en cada capa.

## Capabilities

### New Capabilities
- `autenticacion`: cuentas de usuario, login y logout, sesión con cookie y expiración, creación de cuentas por consola y límite de intentos de login.
- `control-acceso`: roles y permisos, protección de las rutas de la API (401 y 403) y cómo la interfaz oculta o bloquea lo que el rol no permite.
- `seguridad-api`: cabeceras de seguridad, límites de tamaño de peticiones y subidas, y respuestas de error sin detalles internos.

### Modified Capabilities
- `movimientos-stock`: cada movimiento registra su autor, y el historial (API y pantalla) lo muestra.
- `dashboard-inventario`: el requisito "Dashboard como página de inicio" hoy fija las cuatro secciones de la navegación. Pasa a mostrar solo las que el rol permite.
- `marco-aplicacion` (creada por `layout-inventario`):
  - el espacio del usuario deja de estar vacío: muestra el usuario y "Cerrar sesión";
  - la navegación muestra solo las secciones permitidas.

  Requiere que `layout-inventario` esté archivado antes de archivar este cambio.

## Impact

- **Base de datos:** una migración nueva agrega:
  - la tabla `usuarios` (nombre único sin distinguir mayúsculas, hash y rol);
  - la tabla `sesiones` (hash del token, usuario y vencimiento);
  - la columna `movimientos.usuario_id`, nula para los movimientos existentes.

  No borra ni modifica datos existentes.
- **API:**
  - Rutas nuevas `POST`, `GET` y `DELETE /api/sesion`.
  - Todas las demás exigen la cookie de sesión.
  - El historial y la respuesta de `POST /api/movimientos` agregan el campo `usuario`.
  - Se suman las respuestas 401, 403 y 429.
- **Servidor:**
  - `domain/` gana roles y permisos.
  - `application/` gana los casos de uso de autenticación y nuevos puertos (repositorios, hasher, generador de tokens).
  - `infrastructure/` gana los repositorios de usuarios y sesiones, el hasher argon2 y el CLI de cuentas.
  - `interfaces/http/` gana el middleware de sesión y permisos, helmet, el límite de intentos y la ruta de sesión.
  - Los tests existentes se autentican con un usuario admin creado en `inventario_test`, sin cambiar sus aserciones.
- **Dependencias nuevas del servidor:** `argon2`, `helmet` y `express-rate-limit`.
- **Cliente:**
  - `api/sesion.js`;
  - `features/sesion/` (login, proveedor de sesión y menú del usuario);
  - un contexto de sesión en `compartido/`;
  - cambios en `App.jsx`, `Encabezado.jsx`, `ProductosLista.jsx` y el historial de `Movimientos.jsx`.
- **Uso local:** después de migrar hay que ejecutar una vez `npm run crear-admin` para poder entrar.
- **Dependencia de otro cambio:** se apoya en el `Layout` de `layout-inventario`, que conviene commitear y archivar antes de aplicar este.
