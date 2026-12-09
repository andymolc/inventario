# Diseño: autenticacion-seguridad

## Context

- **Backend.** El servidor sigue la arquitectura limpia de `docs/arquitectura.md`:
  - `domain/` es puro;
  - `application/` tiene los casos de uso con puertos;
  - `infrastructure/` tiene pg, los lectores y la configuración;
  - `interfaces/http/` tiene Express y zod;
  - `server/src/app.js` es la raíz de composición.

  `server/test/arquitectura.test.js` hace cumplir las dependencias.
- **API.** `crearApp.js` monta `express.json({ limit: '5mb' })` para todas las rutas, `/api/salud` y cinco routers.
  - `manejadorErrores` ya responde `{ error: { codigo, mensaje, detalles? } }`, traduce los errores de PostgreSQL a mensajes del negocio y deja los 500 genéricos.
  - `rutas/cargas.js` usa multer con 2 MB y un archivo.
- **Movimientos.**
  - `registrarMovimiento` y `cargas.aplicar` insertan en `movimientos` (`insertar` e `insertarVarios`).
  - `historial` devuelve `id`, `tipo`, `cantidad`, `fecha` y `creadoEn`.
  - El seed inserta movimientos directamente con SQL.
- **Tests del servidor.**
  - 209 tests usan `api()` (supertest) sin autenticación.
  - `setup.js` vacía `movimientos` y `productos` antes de cada test.
  - `global-setup.js` aplica las migraciones a `inventario_test`.
- **Cliente.**
  - `api/cliente.js` (`pedir`) es el único lugar con `fetch`.
  - `compartido/` no puede importar `api/` ni `features/`.
  - `Layout` acepta `usuario` (de `layout-inventario`, aún sin commit ni archivo).
  - `Encabezado` tiene la lista fija `SECCIONES`.
- **Entorno.** Node 22 (helmet 9 lo exige) y macOS x86_64. `argon2` publica binarios precompilados para esta plataforma.

## Goals / Non-Goals

**Goals:**
- **Un solo lugar para las reglas de permisos** (`domain/permisos.js`). La API las aplica y la interfaz las recibe en la sesión.
- **El dominio y los casos de uso no conocen cookies, Express ni argon2.**
- **Los 209 tests existentes siguen pasando sin cambiar sus aserciones.** Solo cambia cómo `helpers.js` obtiene la sesión.

**Non-Goals:**
- Pantalla de gestión de usuarios, cambio o recuperación de contraseña, y bloqueo o baja de cuentas. Se documentan como pendientes en `docs/seguridad.md`.
- Tokens para clientes externos (API keys, OAuth, JWT), 2FA y registro de auditoría más allá del autor del movimiento.
- Servir el frontend desde Express. La CSP de helmet aplica a las respuestas de la API.

## Decisions

### 1. Sesiones guardadas en PostgreSQL, no JWT

- **Token.** Al iniciar sesión se generan 32 bytes aleatorios (`crypto.randomBytes`, en base64url): es el token de la cookie.
- **Tabla `sesiones`.** Guarda `token_hash` (SHA-256 del token, clave primaria), `usuario_id`, `creada_en` y `expira_en` (`creada_en` + 8 h).
- **Cada petición** busca la sesión por el hash del token, con `expira_en > ahora`, y la une con el usuario.
- **Cerrar sesión** borra la fila.
- **Limpieza.** Las sesiones vencidas se borran al iniciar cualquier sesión (`DELETE ... WHERE expira_en <= ahora`). No hace falta un proceso aparte.

*Alternativa:* JWT en la cookie. Se descarta porque no se puede invalidar al cerrar sesión sin una lista de revocación, que vuelve a requerir estado. El costo de la sesión en base es una consulta indexada por petición.

*Por qué un hash del token:* si se filtra la base, sus filas no sirven como cookies. SHA-256 basta porque el token tiene 256 bits de entropía; no hace falta un hash lento.

### 2. Expiración absoluta con reloj inyectado

`expira_en` se fija al crear la sesión y no se renueva. La hora sale de `reloj.ahora()` (un `Date`), que se agrega al puerto `Reloj` y en `app.js` se implementa con `new Date()`. Los tests de expiración usan un reloj falso, sin esperar 8 horas.

La cookie lleva `Max-Age=28800`. El servidor no confía en ella: vale `expira_en`.

### 3. argon2id con los parámetros por defecto de la librería

Se usa el paquete `argon2`, con `argon2id`, `memoryCost` de 64 MiB, `timeCost` 3 y `parallelism` 4.

- El hasher es un puerto (`Hasher { hash(texto), verificar(hash, texto) }`) implementado en `infrastructure/seguridad/hasherArgon2.js`. Los tests de casos de uso usan un doble rápido.
- **Usuario inexistente.** El caso de uso verifica igual contra un hash señuelo, calculado una vez al arrancar a partir de bytes aleatorios. Así el tiempo de respuesta no revela si el usuario existe. El señuelo no es una contraseña por defecto: nadie conoce su texto.

*Alternativa:* `bcryptjs`, que es JS puro y no necesita binario. Se descarta porque argon2id es la recomendación actual de OWASP, y porque bcrypt trunca las contraseñas a 72 bytes.

### 4. Modelo de datos (migración nueva)

```sql
CREATE TABLE usuarios (
  id serial PRIMARY KEY,
  nombre text NOT NULL,
  hash text NOT NULL,
  rol text NOT NULL CONSTRAINT usuarios_rol_valido CHECK (rol IN ('admin', 'operador')),
  creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX usuarios_nombre_unico ON usuarios (lower(nombre));

CREATE TABLE sesiones (
  token_hash text PRIMARY KEY,
  usuario_id integer NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  creada_en timestamptz NOT NULL,
  expira_en timestamptz NOT NULL
);
CREATE INDEX sesiones_expira_idx ON sesiones (expira_en);

ALTER TABLE movimientos ADD COLUMN usuario_id integer REFERENCES usuarios (id) ON DELETE RESTRICT;
```

- **`usuario_id` es nulo** en los movimientos existentes y en los del seed. No se inventa un usuario "sistema".
- **`ON DELETE RESTRICT`** impide borrar un usuario con movimientos. Hoy no se borran usuarios; queda documentado.
- **`down`** elimina la columna y las dos tablas.

### 5. Roles y permisos en el dominio

`domain/permisos.js` define:
- `ROLES = ['admin', 'operador']`;
- los permisos con nombre: `catalogo.ver`, `productos.editar` (crear, editar y eliminar), `movimientos.registrar`, `dashboard.ver` y `cargas.usar`;
- `PERMISOS_POR_ROL`: el admin tiene todos; el operador tiene `catalogo.ver`, `movimientos.registrar` y `dashboard.ver`;
- `permisosDe(rol)` y `puede(rol, permiso)`.

| Ruta | Permiso |
|---|---|
| `GET /api/salud`, `GET /api/categorias`, `GET /api/productos`, `GET /api/productos/:sku`, `GET /api/productos/:sku/movimientos` | `catalogo.ver` |
| `POST /api/productos`, `PATCH /api/productos/:sku`, `DELETE /api/productos/:sku` | `productos.editar` |
| `POST /api/movimientos` | `movimientos.registrar` |
| `GET /api/dashboard/*` | `dashboard.ver` |
| `/api/cargas/*` (plantilla, vista previa, aplicar) | `cargas.usar` |
| `GET` y `DELETE /api/sesion` | solo sesión |

`domain/usuario.js` normaliza el nombre (recorta espacios y compara sin distinguir mayúsculas). También valida la contraseña: al menos 10 caracteres y distinta del nombre. La usan el CLI y el caso de uso.

### 6. Casos de uso y puertos

`application/autenticacion.js`, creado con `crearCasosAutenticacion({ usuarios, sesiones, hasher, tokens, reloj })`, ofrece:

| Operación | Qué hace | Devuelve o lanza |
|---|---|---|
| `iniciarSesion({ nombre, contrasena })` | Verifica las credenciales (con el señuelo si el usuario no existe), borra las sesiones vencidas y crea la sesión. | `{ token, expiraEn, usuario: { nombre, rol, permisos } }`, o `NoAutenticado('CREDENCIALES_INVALIDAS')` |
| `sesionActual(token)` | Busca la sesión vigente. | `{ id, nombre, rol, permisos }`, o `NoAutenticado('NO_AUTENTICADO')` |
| `cerrarSesion(token)` | Borra la sesión. | — |
| `crearUsuario({ nombre, contrasena, rol })` | Valida con el dominio y comprueba que el usuario no exista. | `Conflicto('USUARIO_EXISTENTE')` si ya existe |
| `autorizar(usuario, permiso)` | Comprueba el permiso. | `SinPermiso`, si falta |

Cambios en otros archivos de la capa:
- **`domain/errores.js`** gana `NoAutenticado` (→ 401) y `SinPermiso` (→ 403), ambos subclases de `ErrorDominio`.
- **`puertos.js`** agrega `RepositorioUsuarios`, `RepositorioSesiones`, `Hasher` y `GeneradorTokens` (`nuevo()` y `huella(token)`), y amplía `Reloj` con `ahora()`.
- **Autor de los movimientos.** `registrarMovimiento(datos, { usuarioId })` y `cargas.aplicar(datos, { usuarioId })` reciben el autor como segundo argumento, que la ruta toma de la sesión. Nunca sale del cuerpo. `movimientos.insertar` e `insertarVarios` guardan `usuario_id`.
- **Historial.** Hace `LEFT JOIN usuarios` y devuelve `usuario` (el nombre o `null`). La respuesta de `POST /api/movimientos` incluye `movimiento.usuario`.

### 7. Borde HTTP: el orden de los middlewares

En `crearApp.js`:

1. `app.disable('x-powered-by')` y `helmet()`, con su configuración por defecto: CSP `default-src 'self'` con `frame-ancestors 'self'` (y `X-Frame-Options: SAMEORIGIN`), nosniff y `Referrer-Policy: no-referrer`.
2. `POST /api/sesion`: el límite de intentos, `express.json({ limit: '100kb' })` y la ruta de login. Es la única ruta pública.
3. `app.use('/api', requiereSesion)` y `autorizarRuta` (ver el punto 5). Lee la cookie `sesion`, llama a `sesionActual` y pone `req.usuario`. Sin sesión lanza `NoAutenticado`.

   Al estar antes de los routers, también protege `/api/salud` y las rutas inexistentes: un 401 no revela qué rutas existen.
4. `express.json`:
   - con `limit: '5mb'` solo en `POST /api/cargas/aplicar`;
   - con `limit: '100kb'` en el resto.
5. Justo después de la sesión, `autorizarRuta` consulta la tabla de permisos (`interfaces/http/permisosRutas.js`), que es la tabla de la decisión 5 escrita como reglas de método y ruta. Corre antes que cualquier parser (JSON, multer, zod), así que un operador recibe 403 aunque su cuerpo sea inválido o falte el archivo.

   *Ajuste durante la implementación:* se descartó declarar `permiso('...')` en cada router. El JSON se parsea antes de llegar a los routers, y un cuerpo mal formado habría dado 400 en lugar de 403. La tabla central además deja todos los permisos de la API en un solo archivo, cubierto por `test/permisos.test.js`. Una ruta sin regla solo exige sesión: es el caso de `/api/sesion` y de las rutas inexistentes, que responden 404.
6. `rutaNoEncontrada`, `erroresSubida` y `manejadorErrores`, como hoy, más el caso 401/403/429.

**Cookie.** Se lee con un parser mínimo propio en `interfaces/http/cookies.js` (split de `Cookie`), sin dependencia nueva. Se escribe con `res.cookie('sesion', token, { httpOnly: true, sameSite: 'strict', secure: config.cookieSegura, maxAge: 8 h, path: '/' })`.
- `config.cookieSegura` sale de la variable `COOKIE_SEGURA`. Por defecto vale `true` si `NODE_ENV=production` y `false` si no, porque en desarrollo se usa http.
- Se agrega a `.env.example` con un comentario.

**Límite de intentos.** Se usa `express-rate-limit` en `POST /api/sesion`:
- ventana de 15 min, `limit: 5`;
- `skipSuccessfulRequests: true`, para que solo cuenten los fallos;
- `keyGenerator`: IP + nombre normalizado;
- el manejador responde 429 `DEMASIADOS_INTENTOS` con `Retry-After` (`standardHeaders: 'draft-7'`).

El almacén es la memoria del proceso (documentado como límite para varias instancias). Los tests construyen la app con un límite propio y un almacén nuevo, para no afectarse entre sí.

**Subidas.** Multer pasa a `limits: { fileSize: 2 MB, files: 1, fields: 5, fieldSize: 1024, parts: 7 }`. Los nuevos errores de multer se traducen a `400 ARCHIVO_INVALIDO`, como hoy.

**Errores.**
- `manejadorErrores` ya responde 500 genérico y registra el detalle con `console.error`. Se mantiene, y se agregan 401, 403 y 429 por tipo.
- El cuerpo de `rutaNoEncontrada` conserva su texto actual (método y ruta pedida, que no son datos internos). Ahora solo se ve con sesión.
- Se agrega un test que fuerza un error de pg sin traducir y comprueba que la respuesta no contiene el mensaje original.

**Login fallido y helpers.** Un login fallido responde 401 `CREDENCIALES_INVALIDAS`. `crearAppHttp` recibe `{ casos, reloj, config: { cookieSegura, limiteLogin } }` desde `app.js`, y los tests pueden reemplazarlos.

### 8. CLI de cuentas

`server/src/crearUsuario.js` es un CLI, como `seed.js` y `migrate.js`, que usa el caso `crearUsuario` con el repositorio y el hasher reales.

- **Scripts:**
  - `npm run crear-admin` ejecuta `node src/crearUsuario.js --rol admin`.
  - `npm run crear-usuario` ejecuta `node src/crearUsuario.js` y pregunta el rol (admin u operador).
  - Ambos tienen alias en la raíz (`npm run crear-admin -w server`).
- **Entrada.** Usa `readline` de Node.
  - La contraseña se pide dos veces sin eco. Con TTY, se silencia la salida mientras se escribe.
  - Sin TTY (entrada por tubería) se leen las líneas tal cual. Así el CLI se prueba de punta a punta con `spawn`, sin que eso agregue contraseñas al código.
- **Errores.** Ante un error del dominio (contraseña corta, igual al usuario, sin confirmar o usuario existente), muestra el mensaje y termina con código 1. Nunca imprime la contraseña ni el hash.

### 9. Tests del servidor con sesión

- **`global-setup.js`**, después de migrar, vacía `sesiones` y `usuarios`. Luego crea las cuentas de prueba `admin-test` y `operador-test` con contraseñas generadas al azar en cada ejecución, que pasa a los tests por variables de entorno del proceso.
- **`helpers.js`** inicia sesión una vez por archivo y guarda la cookie. `api()` devuelve un envoltorio de supertest con `get`, `post`, `patch`, `put` y `delete`, que agrega la cookie del admin. Así los tests existentes no cambian.
  - `apiComo('operador')` da la cookie del operador.
  - `apiSinSesion()` da `request(app)` sin cookie.
- **Datos.** `setup.js` sigue vaciando `movimientos` y `productos`. Las cuentas y sus sesiones se conservan entre tests.
- **Tests de autenticación.** Los que crean cuentas propias las borran en su propio `afterEach`. Los de expiración y límite de intentos construyen su app con un reloj falso y su propio límite.

### 10. Cliente: sesión, protección de rutas y menú del usuario

- **`api/sesion.js`:** `iniciarSesion(nombre, contrasena)`, `sesionActual()` y `cerrarSesion()`.
- **`api/cliente.js`:** agrega `alNoAutenticado(fn)`, un único suscriptor que `pedir` llama ante un 401 de cualquier ruta salvo el login. Así la feature de sesión se entera de que la sesión venció, sin que `api/` importe React ni features.
- **`compartido/sesion.js`:** `SesionContexto` y `useSesion()`, que devuelve `{ usuario, puede(permiso), cerrarSesion }`. Es solo el contexto, sin `api/`, para que lo usen el encabezado y las features.
- **`features/sesion/`:**
  - **`ProveedorSesion.jsx`** consulta `sesionActual()` al montar. Muestra "Cargando…" mientras tanto y, sin sesión, `<Login>`. Se suscribe a `alNoAutenticado` y entonces vuelve al login con el aviso de sesión vencida. Provee el contexto.
  - **`Login.jsx`** es el formulario (usuario y contraseña, con `autocomplete` `username` y `current-password`). Muestra los errores con `Aviso` y, al entrar, conserva la ruta actual: el login se muestra en la URL pedida, así que no hace falta redirigir.
  - **`MenuUsuario.jsx`** muestra el nombre, el rol y el botón "Cerrar sesión".
- **`compartido/RequierePermiso.jsx`** envuelve una ruta y muestra "No tienes permiso para ver esta página" si falta el permiso.
- **`App.jsx`:**
  - envuelve todo en `<ProveedorSesion>`;
  - pasa `usuario={<MenuUsuario />}` al `Layout`;
  - protege `/productos/nuevo`, `/productos/:sku/editar` y `/cargas` con `RequierePermiso`.

  El login se muestra dentro de `<Layout sinNavegacion>`, que muestra marca y pie, pero no la navegación ni el botón de menú.
- **`Encabezado`:** cada entrada de `SECCIONES` lleva su `permiso`, y se filtran con `useSesion().puede`.
- **`ProductosLista`:** oculta "Nuevo producto", "Editar" y "Eliminar" sin `productos.editar`.
- **`Movimientos`:** agrega la columna Usuario al historial (`m.usuario ?? '—'`).
- **Plantilla.** `URL_PLANTILLA` sigue siendo un enlace directo. La cookie viaja porque es el mismo origen (proxy de Vite) y `SameSite=Strict` lo permite.

*Alternativa:* una ruta `/login` con redirección. Se descarta porque mostrar el login en lugar del contenido conserva la URL pedida sin estado extra. Además, evita que una URL `/login` quede en el historial tras entrar.

### 11. Regla de arquitectura

`server/test/arquitectura.test.js` agrega `argon2`, `helmet`, `express-rate-limit` y `node:crypto` a la lista de lo que `domain/` y `application/` no pueden importar. Ya prohíbe todo paquete npm en esas capas; se agrega `node:crypto` de forma explícita. Hashing y tokens viven en `infrastructure/seguridad/`.

`client/test/arquitectura.test.js` no cambia: `compartido/sesion.js` no importa `api/`.

## Risks / Trade-offs

- **[El cambio BREAKING rompe a cualquier cliente que use la API sin sesión]** → Hoy el único cliente es el frontend, que se actualiza en el mismo cambio. Se documenta en el README.
- **[Tras migrar, nadie puede entrar hasta crear un admin]** → El README y la salida de `npm run migrate` indican ejecutar `npm run crear-admin`. Si no hay usuarios, el servidor lo advierte al arrancar.
- **[El límite de intentos en memoria se pierde al reiniciar y no se comparte entre instancias]** → Es aceptable con una instancia. Se documenta en `docs/seguridad.md`, con la opción de un almacén compartido.
- **[`trust proxy` sin configurar detrás de un proxy hace que todas las IPs se vean iguales]** → En desarrollo, Vite hace de proxy y todas las IPs son locales: el límite queda efectivamente por usuario. Para producción, `docs/seguridad.md` indica configurar `trust proxy` con la cantidad de saltos.
- **[argon2 usa 64 MiB por verificación; muchos logins simultáneos consumen memoria]** → El límite de intentos acota los abusos, y el uso esperado es de pocos usuarios.
- **[Los tests del servidor dependen del login]** → El login se hace una vez por archivo, para no pagar argon2 en cada test, y `global-setup` crea las cuentas.
- **[La CSP de helmet podría bloquear el frontend si algún día lo sirve Express]** → Hoy no lo sirve. Se anota en `docs/seguridad.md`.
- **[`DELETE /api/productos` y los movimientos sin autor]** → No hay interacción: `usuario_id` nulo es válido y la baja sigue bloqueada si hay movimientos.

## Migration Plan

1. Antes de aplicar, `layout-inventario` debe estar commiteado y archivado: este cambio modifica su spec `marco-aplicacion` y usa su `Layout`.
2. `npm install`, para las dependencias nuevas, y `npm run migrate`: crea `usuarios` y `sesiones` y agrega `movimientos.usuario_id`, sin tocar los datos existentes.
3. `npm run crear-admin` una vez en cada base, de desarrollo y de producción. No se resiembra `inventario`.
4. **Reversión:**
   - revertir el commit;
   - ejecutar `npm run migrate -- down 1`, que elimina las tablas y la columna, con lo que se pierde el autor de los movimientos registrados mientras tanto;
   - las cuentas se pierden.
