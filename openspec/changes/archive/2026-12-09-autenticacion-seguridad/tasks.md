# Tareas

## 1. Preparación y línea base

- [x] 1.1 Confirmar que `layout-inventario` está commiteado y archivado: `openspec/specs/marco-aplicacion/spec.md` existe y `openspec validate autenticacion-seguridad --strict` no muestra el aviso de spec destino inexistente. Si no lo está, pausar y pedírselo al usuario.
- [x] 1.2 Registrar la línea base: totales de `npm test` y la salida de `npm audit`. Verificar que todo pasa y anotar los totales.
- [x] 1.3 Instalar `argon2`, `helmet` y `express-rate-limit` en `server`. Verificar:
  - `npm ls argon2 helmet express-rate-limit` los lista;
  - `node -e "import('argon2').then(a => a.hash('x')).then(console.log)"` produce un hash `$argon2id$`;
  - `npm audit` no agrega vulnerabilidades altas ni críticas respecto de la línea base.

## 2. Dominio

- [x] 2.1 Crear `server/src/domain/permisos.js` (roles, permisos, `PERMISOS_POR_ROL`, `permisosDe`, `puede`) y `domain/usuario.js` (normalizar nombre, validar contraseña: al menos 10 caracteres y distinta del nombre). Agregar `NoAutenticado` y `SinPermiso` a `domain/errores.js`. Verificar con tests en `server/test/dominio/`:
  - la matriz completa de permisos por rol (decisión 5);
  - contraseña corta, igual al nombre sin distinguir mayúsculas, y válida;
  - normalización del nombre.

## 3. Base de datos e infraestructura

- [x] 3.1 Crear la migración `usuarios`, `sesiones` y `movimientos.usuario_id` (decisión 4). Verificar:
  - en `inventario_test`, `npm run migrate` aplica y `npm run migrate -- down 1` revierte, sin errores;
  - en `inventario`, `npm run migrate` aplica sin perder datos: el número de productos y de movimientos es igual antes y después. **No** usar `seed --reset` ni borrar datos (CLAUDE.md).
- [x] 3.2 Crear los repositorios de `usuarios` (`buscarPorNombre`, `crear`, `contar`) y `sesiones` (`crear`, `buscarVigente` con join a usuario, `borrar`, `borrarVencidas`), y registrarlos en `repositorios/index.js`. Verificar con tests de integración contra `inventario_test`:
  - unicidad sin distinguir mayúsculas (violación de `usuarios_nombre_unico`);
  - `buscarVigente` ignora las vencidas;
  - `borrar` invalida.
- [x] 3.3 Crear `infrastructure/seguridad/hasherArgon2.js` (argon2id) y `infrastructure/seguridad/tokens.js` (`randomBytes(32)` en base64url y huella SHA-256). Agregar `ahora()` al reloj de `app.js` y `cookieSegura` (`COOKIE_SEGURA`) a `config.js` y `.env.example`. Verificar con tests:
  - el hash empieza por `$argon2id$` y verifica bien y mal;
  - dos tokens son distintos y tienen 43 caracteres;
  - la huella es determinista.

## 4. Casos de uso

- [x] 4.1 Crear `application/autenticacion.js` (decisión 6) y sus puertos en `puertos.js`. Verificar con tests unitarios con dobles en memoria y reloj falso:
  - login correcto, devolviendo los permisos;
  - contraseña incorrecta y usuario inexistente dan el mismo error `CREDENCIALES_INVALIDAS`, y en ambos casos se llama una vez a `hasher.verificar`;
  - la sesión vence a las 8 h exactas: vigente a 7:59, inválida a 8:01;
  - `cerrarSesion` invalida;
  - las vencidas se borran al iniciar sesión;
  - `crearUsuario` rechaza duplicados (`USUARIO_EXISTENTE`) y contraseñas inválidas;
  - `autorizar` lanza `SinPermiso`.
- [x] 4.2 Hacer que `registrarMovimiento` y `cargas.aplicar` reciban `{ usuarioId }`. `movimientos.insertar` e `insertarVarios` guardan `usuario_id`, y `historial` devuelve `usuario` (nombre o `null`) con `LEFT JOIN`. Verificar:
  - con tests unitarios, que el autor llega al repositorio;
  - con un test de repositorio, que el historial devuelve el nombre del autor y `null` en un movimiento sin autor.

## 5. Borde HTTP

- [x] 5.1 Agregar `interfaces/http/cookies.js`, el middleware `requiereSesion`, el helper `permiso(nombre)` y las rutas `POST`, `GET` y `DELETE /api/sesion`. Reordenar `crearApp.js` según la decisión 7: helmet, login público, sesión en todo `/api`, JSON de 100 KB salvo `cargas/aplicar` y permisos antes de multer y zod. Traducir `NoAutenticado` a 401 y `SinPermiso` a 403 en `manejadorErrores`, y pasar el autor desde `req.usuario` en movimientos y cargas.
- [x] 5.2 Actualizar `global-setup.js` (cuentas `admin-test` y `operador-test` con contraseñas aleatorias) y `helpers.js` (`api()` con la cookie del admin, `apiComo('operador')` y `apiSinSesion()`) según la decisión 9. Verificar que los 209 tests de la línea base pasan sin cambiar ninguna aserción: `git diff -U0 -- server/test | grep -E '^-.*expect\('` vacío.
- [x] 5.3 Agregar `server/test/autenticacion.test.js`. Verificar:
  - login correcto: 200, `Set-Cookie` con `HttpOnly`, `SameSite=Strict` y `Max-Age=28800`, y sin `Secure` con `COOKIE_SEGURA=false`, pero con `Secure` en una app construida con `cookieSegura: true`;
  - credenciales incorrectas y usuario inexistente dan la misma respuesta 401;
  - `GET /api/sesion` con y sin cookie;
  - logout y reutilización de la cookie (401);
  - sesión vencida con reloj falso;
  - el sexto intento fallido da 429 con `Retry-After` y el mismo bloqueo no afecta a otro usuario;
  - el login correcto no cuenta como fallo.
- [x] 5.4 Agregar `server/test/permisos.test.js`, que recorre la tabla de la decisión 5. Verificar:
  - cada ruta sin cookie da 401, incluidas `/api/salud` y una ruta inexistente;
  - cada ruta de admin con el operador da 403, también con cuerpo inválido o sin archivo;
  - las rutas permitidas al operador responden igual que al admin;
  - un movimiento del operador queda con su autor aunque el cuerpo traiga `usuario: "otro"`;
  - una carga aplicada por el admin queda con su autor en todas las filas.
- [x] 5.5 Agregar `server/test/seguridad.test.js`. Verificar:
  - las cabeceras de helmet están presentes y `X-Powered-By` no, también en un 401;
  - un JSON de 200 KB a `POST /api/productos` da 413 `DEMASIADO_GRANDE`;
  - `POST /api/cargas/aplicar` acepta 5000 filas;
  - un archivo de más de 2 MB da 400 `ARCHIVO_DEMASIADO_GRANDE`;
  - un campo de formulario de más de 1 KB da 400 `ARCHIVO_INVALIDO`;
  - un error de pg sin traducir, provocado con un repositorio reemplazado, da 500 `ERROR_INTERNO` sin el mensaje original en el cuerpo.
- [x] 5.6 Ampliar `server/test/arquitectura.test.js` con `node:crypto` prohibido en `domain/` y `application/` (decisión 11). Verificar que pasa, y que falla si se agrega a propósito `import 'argon2'` en `application/autenticacion.js` (probarlo y revertirlo).

## 6. CLI de cuentas

- [x] 6.1 Crear `server/src/crearUsuario.js` y los scripts `crear-admin` y `crear-usuario` en `server/package.json` y en el `package.json` raíz (decisión 8). Verificar con un test que lanza el CLI con `spawn` contra `inventario_test` y entrada por tubería:
  - crea un admin y un operador;
  - rechaza contraseña corta, igual al usuario, sin confirmar y usuario existente, con código de salida 1;
  - la salida nunca contiene la contraseña ni el hash;
  - `grep -rniE "contrase(ñ|n)a.*=.*['\"][^'\"]{4,}" server/src` no encuentra contraseñas fijas.

## 7. Cliente

- [x] 7.1 Agregar `api/sesion.js` y `alNoAutenticado` en `api/cliente.js`, y exportarlos desde `api/index.js`. Verificar con tests en `client/test/api.test.js`:
  - las rutas y métodos de sesión;
  - un 401 de una ruta común llama al suscriptor;
  - un 401 del login no lo llama.
- [x] 7.2 Crear `compartido/sesion.js` (contexto y `useSesion`), `compartido/RequierePermiso.jsx` y `features/sesion/` (`ProveedorSesion.jsx`, `Login.jsx`, `MenuUsuario.jsx`). Agregar `sinNavegacion` al `Layout`. Verificar con `client/test/Sesion.test.jsx`:
  - sin sesión, `/movimientos` muestra el login sin navegación y tras entrar muestra Movimientos;
  - un error de credenciales conserva el usuario escrito;
  - un 401 posterior muestra el login con "Tu sesión venció. Vuelve a iniciar sesión.";
  - "Cerrar sesión" llama a la API y vuelve al login;
  - el encabezado muestra nombre, rol y botón.
- [x] 7.3 Filtrar `SECCIONES` por permiso en `Encabezado`, proteger `/productos/nuevo`, `/productos/:sku/editar` y `/cargas` con `RequierePermiso` en `App.jsx`, ocultar las acciones de edición en `ProductosLista` y agregar la columna Usuario (`—` si es nula) al historial de `Movimientos`. Verificar:
  - con tests, que el operador no ve Carga masiva, Nuevo, Editar ni Eliminar, y ve "No tienes permiso para ver esta página" en `/cargas`;
  - con tests, que el admin ve todo;
  - con tests, que el historial muestra el autor y "—";
  - que los tests existentes del cliente pasan sin cambiar aserciones: solo cambian los mocks, para proveer una sesión de admin.
- [x] 7.4 Verificar de punta a punta con el servidor y Vite apuntando a `inventario_test` (con un admin y un operador creados con el CLI), en Chrome headless a 1280 y 375 px:
  - el login, y la entrada del admin y del operador;
  - lo que ve cada rol en la navegación y en productos;
  - registrar un movimiento como operador y ver su nombre en el historial;
  - cerrar sesión;
  - la cookie tiene `HttpOnly` y `SameSite=Strict`, comprobado con `Network.getCookies` por CDP.

  Guardar las capturas en el scratchpad.

## 8. Documentación

- [x] 8.1 Crear `docs/seguridad.md`:
  - **Implementado:** hash, sesión y cookie, roles y matriz de permisos, límite de intentos, helmet, límites de tamaño, errores sin detalles y autor de los movimientos.
  - **Operación:** crear el primer admin y crear operadores.
  - **Pendiente para producción:** HTTPS y `COOKIE_SEGURA`, `trust proxy`, backups y prueba de restauración, recuperación y cambio de contraseña, gestión y baja de usuarios, almacén compartido para el límite de intentos, rotación de logs y monitoreo, CSP si Express sirve el frontend, y auditoría de dependencias.

  Verificar que cada medida descrita como implementada tiene su test, citado por nombre de archivo.
- [x] 8.2 Actualizar `docs/arquitectura.md` (piezas nuevas por capa, recorrido de una petición con sesión y permiso, `compartido/sesion.js` y `features/sesion/`), el README (paso `npm run crear-admin` tras migrar, y la API exige sesión) y `.env.example`. Verificar que los archivos y comandos citados existen y que los comandos funcionan tal como están escritos.

## 9. Verificación final

- [x] 9.1 Verificación final:
  - `npm test` pasa con los tests de la línea base más los nuevos, sin aserciones previas cambiadas;
  - `npm audit` sin vulnerabilidades altas ni críticas nuevas;
  - `vite build` compila;
  - la base `inventario` conserva sus productos y movimientos (los mismos conteos de 3.1);
  - `openspec validate autenticacion-seguridad --strict` sin errores ni avisos.

## Workflow follow-up

- Crear el admin de desarrollo con `npm run crear-admin`. Lo ejecuta el usuario, porque la contraseña se escribe por consola: `! npm run crear-admin`.
- Revisar, hacer commit cuando el usuario lo pida y archivar con `/openspec-archive-change autenticacion-seguridad`, después de archivar `layout-inventario`.
