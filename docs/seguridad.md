# Seguridad

Esta página resume qué protege hoy la aplicación, cómo se administran las cuentas y qué falta antes de exponerla en producción. Cada medida implementada cita el test que la verifica. Los tests del servidor están en `server/test/` y los del cliente en `client/test/`.

## Implementado

### Contraseñas

- Se guardan solo como hash **argon2id** (m = 64 MiB, t = 3, p = 4) con sal aleatoria, nunca en texto plano. Tests: `seguridad-infra.test.js`, `aplicacion/autenticacion.test.js` ("guarda el hash, nunca la contraseña") y `crearUsuario.test.js`.
- Una contraseña válida tiene entre 10 y 256 caracteres y no puede ser igual al nombre de usuario. Test: `dominio/usuarios.test.js`.
- El nombre de usuario es único sin distinguir mayúsculas, tanto en el código como con un índice único en la base. Tests: `aplicacion/autenticacion.test.js` y `crearUsuario.test.js`.
- Un usuario inexistente y una contraseña incorrecta dan la misma respuesta (401 `CREDENCIALES_INVALIDAS`). En los dos casos se verifica un hash argon2, contra un hash señuelo si la cuenta no existe, así que el tiempo de respuesta no revela qué cuentas existen. Tests: `autenticacion.test.js` y `aplicacion/autenticacion.test.js` ("verifica contra el señuelo").

### Sesión y cookie

- La sesión vive en el servidor, en la tabla `sesiones`. El token es de 32 bytes aleatorios y la base guarda solo su huella SHA-256: quien lea la base no puede usar las sesiones. Tests: `seguridad-infra.test.js` y `autenticacion.test.js` ("guarda solo la huella del token").
- La cookie `sesion` es `HttpOnly`, `SameSite=Strict` y `Path=/`, con `Max-Age` de 8 horas. Lleva `Secure` cuando `COOKIE_SEGURA=true`, que es el valor por defecto con `NODE_ENV=production`. Tests: `autenticacion.test.js`. Además se comprobó en Chrome con `Network.getCookies`, y `document.cookie` no la ve.
- La sesión vence **8 horas después del login**, aunque haya actividad. Tests: `autenticacion.test.js` ("vigente a las 7:59 y 401 a las 8:01") y `aplicacion/autenticacion.test.js`.
- Cerrar sesión (`DELETE /api/sesion`) borra la sesión en el servidor: la cookie anterior deja de servir aunque alguien la haya copiado. Test: `autenticacion.test.js`.
- Al iniciar sesión se borran las sesiones vencidas. Test: `aplicacion/autenticacion.test.js`.
- `SameSite=Strict` impide que otro sitio envíe peticiones con la sesión del usuario (CSRF).

### Roles y permisos

Todo `/api` exige sesión, salvo `POST /api/sesion` (el login). Sin sesión, la API responde **401**. Con sesión pero sin el permiso, responde **403**, y esa comprobación se hace antes de leer el cuerpo de la petición.

| Permiso | Rutas | admin | operador |
|---|---|:-:|:-:|
| `catalogo.ver` | `GET /api/salud`, `/api/categorias`, `/api/productos`, `/api/productos/:sku`, `/api/productos/:sku/movimientos` | ✓ | ✓ |
| `productos.editar` | `POST`, `PATCH` y `DELETE` en `/api/productos` | ✓ | |
| `movimientos.registrar` | `POST /api/movimientos` | ✓ | ✓ |
| `dashboard.ver` | `GET /api/dashboard/*` | ✓ | ✓ |
| `cargas.usar` | `/api/cargas/*` (plantilla, vista previa y aplicar) | ✓ | |
| solo sesión | `GET` y `DELETE /api/sesion` | ✓ | ✓ |

- Los permisos de cada rol se definen en `server/src/domain/permisos.js`, y la tabla de rutas en `server/src/interfaces/http/permisosRutas.js`. Tests: `dominio/usuarios.test.js` y `permisos.test.js`, que recorre todas las rutas con cada rol y sin sesión.
- La interfaz oculta lo que el rol no puede hacer: Carga masiva en la navegación, y Nuevo, Editar y Eliminar en productos. En `/cargas` y en los formularios de producto, el operador ve "No tienes permiso para ver esta página." Test: `client/test/Sesion.test.jsx`. Esto es solo comodidad: quien decide es la API.

### Autor de los movimientos

- Cada movimiento guarda el usuario que lo registró (`movimientos.usuario_id`), también los de una carga masiva. El autor sale de la sesión, nunca del cuerpo de la petición. El historial muestra la columna Usuario. Tests: `permisos.test.js` ("autor de los movimientos"), `repositorios-cuentas.test.js`, `aplicacion/movimientos.test.js`, `aplicacion/cargas-autor.test.js` y `client/test/Sesion.test.jsx`.
- Los movimientos anteriores a este cambio no tienen autor y se muestran con "—". Un usuario con movimientos no se puede borrar de la base (`ON DELETE RESTRICT`), así que la autoría no se pierde.

### Límite de intentos de login

- Se permiten 5 intentos fallidos cada 15 minutos por cada combinación de IP y usuario (el nombre, sin distinguir mayúsculas). El siguiente intento responde **429** `DEMASIADOS_INTENTOS` con la cabecera `Retry-After`, aunque la contraseña sea correcta. Los inicios de sesión correctos no cuentan como fallo. Bloquear a un usuario no afecta a los demás. Tests: `autenticacion.test.js` ("límite de intentos de login").

### Cabeceras, tamaños y errores

- **helmet** con su configuración por defecto: `Content-Security-Policy` (`default-src 'self'`, `frame-ancestors 'self'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN` y `Referrer-Policy: no-referrer`. Sin `X-Powered-By`. Aplica también a las respuestas 401 y 404. Test: `seguridad.test.js`.
- **Tamaño de los cuerpos JSON:** hasta 100 KB, salvo `POST /api/cargas/aplicar`, que acepta hasta 5 MB (5000 filas). Pasado el límite, la API responde 413. Test: `seguridad.test.js`.
- **Subidas:** un solo archivo de hasta 2 MB, con 5 campos de texto como máximo y de 1 KB cada uno. Si no, la API responde 400. Test: `seguridad.test.js`.
- **Errores sin detalles internos:** un error no previsto responde 500 `{ codigo: 'ERROR_INTERNO', mensaje: 'Error interno del servidor' }`, sin mensajes de PostgreSQL, nombres de tablas ni trazas. El detalle va solo al log del servidor. Las restricciones de la base se traducen a mensajes propios. Test: `seguridad.test.js`.
- **Sin secretos en el código:** no hay usuarios ni contraseñas por defecto. Las cuentas de los tests se crean con contraseñas aleatorias en cada ejecución (`server/test/global-setup.js`).
- La regla de arquitectura impide que `domain/` y `application/` importen hash, criptografía o middlewares de seguridad. Test: `arquitectura.test.js`.

## Operación

### Crear el primer administrador

Tras migrar la base (`npm run migrate`), en la raíz:

```bash
npm run crear-admin
```

El comando pide el usuario y la contraseña (dos veces, sin mostrarla) y crea una cuenta `admin` en la base de `DATABASE_URL`. Al arrancar, si no hay usuarios, la API avisa en la consola con `Aviso: no hay usuarios`.

### Crear operadores (u otros administradores)

```bash
npm run crear-usuario
```

Pide el usuario, el rol (`admin` u `operador`) y la contraseña. Si el usuario ya existe, no lo modifica y termina con error.

No hay, por ahora, una pantalla de administración de usuarios. Para cambiar una contraseña o dar de baja una cuenta hay que hacerlo directamente en la base (ver lo pendiente abajo).

## Pendiente para producción

Lo siguiente **no** está resuelto y debe hacerse antes de exponer la aplicación fuera de una red de confianza:

1. **HTTPS y `COOKIE_SEGURA`.** Servir solo por HTTPS, normalmente detrás de un proxy inverso con TLS (nginx, Caddy, el balanceador del proveedor). Con `NODE_ENV=production`, la cookie ya lleva `Secure` (o se fuerza con `COOKIE_SEGURA=true`). Sin HTTPS el navegador no la enviará y nadie podrá iniciar sesión. Conviene agregar también HSTS en el proxy.
2. **`trust proxy`.** Detrás de un proxy, Express ve la IP del proxy, no la del cliente: el límite de intentos agruparía a todos los usuarios en una sola IP. Hay que configurar `app.set('trust proxy', …)` con la cantidad exacta de proxies, nunca `true` a ciegas, porque eso permitiría falsificar la IP con `X-Forwarded-For`.
3. **Backups y prueba de restauración.** Programar `pg_dump` (o backups del servicio gestionado) con retención fuera del servidor, y **probar una restauración** periódicamente. Un backup que nunca se restauró no está comprobado.
4. **Recuperación y cambio de contraseña.** No existe "olvidé mi contraseña" ni un cambio de contraseña desde la aplicación. Se necesita al menos un cambio de contraseña con sesión (pidiendo la actual), y un restablecimiento por el administrador o por correo con token de un solo uso y vencimiento corto. Al cambiar una contraseña hay que invalidar las sesiones abiertas de esa cuenta.
5. **Gestión y baja de usuarios.** Hoy no se pueden listar, desactivar ni cambiar de rol las cuentas desde la aplicación. Como los movimientos referencian al usuario, la baja debe ser una **desactivación** (por ejemplo, una columna `activo`) que borre sus sesiones, no un borrado.
6. **Almacén compartido para el límite de intentos.** El contador vive en memoria del proceso: se pierde al reiniciar y no se comparte entre varias instancias. Con más de una instancia, usar un almacén compartido (Redis o PostgreSQL) de `express-rate-limit`.
7. **Rotación de logs y monitoreo.** Los errores 500 se escriben en la consola. En producción hay que enviarlos a un sistema de logs con rotación y retención, y alertar ante picos de 401, 429 y 500 y ante el aviso de arranque sin usuarios.
8. **CSP si Express sirve el frontend.** Hoy Vite sirve el cliente en desarrollo y la CSP de helmet solo se aplica a la API. Si en producción Express sirve también `client/dist`, hay que revisar la CSP para esas páginas: scripts y estilos propios, sin `unsafe-inline` y sin orígenes externos.
9. **Auditoría de dependencias.** `npm audit` informa hoy 5 vulnerabilidades moderadas, todas de `glob` (GHSA-c6wh-w8c3-cv3g), que llega por `exceljs` → `archiver`. Afecta a patrones `ignore` de `glob`, que la aplicación no usa, y no viene de las dependencias añadidas por este cambio. Aun así hay que seguirla hasta que `exceljs` la actualice, revisar `npm audit` con regularidad e instalar en producción con `npm ci` y el lockfile.

Otros puntos a considerar más adelante: un límite general de peticiones por IP para toda la API, cierre de sesión por inactividad además del vencimiento a las 8 horas, y un registro de auditoría de inicios de sesión.
