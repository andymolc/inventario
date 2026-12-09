# Arquitectura

El backend sigue una arquitectura limpia en cuatro capas y el frontend se organiza por features con una capa `api` separada. Esta página explica qué va en cada carpeta, cómo dependen entre sí y dónde agregar código nuevo.

## Backend (`server/src/`)

```
              ┌──────────────────────────────────────┐
              │ interfaces/http  (Express, zod,      │
              │   multer, helmet, express-rate-limit)│
              └───────────────┬──────────────────────┘
                              │ llama a
              ┌───────────────▼──────────────────────┐
  app.js ───▶ │ application  (casos de uso, puertos)  │ ◀─── implementa ─── infrastructure
 (composición)└───────────────┬──────────────────────┘              (pg, exceljs, csv-parse,
                              │ usa                                  node-pg-migrate, argon2,
                              │                                      node:crypto)
              ┌───────────────▼──────────────────────┐
              │ domain  (entidades y reglas, JS puro) │
              └──────────────────────────────────────┘
```

**Regla de dependencias:** las flechas apuntan hacia el dominio. Un archivo solo puede importar de su capa o de una capa más interna.

| Capa | Puede importar | No puede importar |
|---|---|---|
| `domain/` | solo `domain/` | ningún paquete npm (ni Express, ni pg, ni zod) |
| `application/` | `application/`, `domain/` | paquetes npm, `infrastructure/`, `interfaces/` |
| `infrastructure/` | `infrastructure/`, `application/`, `domain/`, npm | `interfaces/` |
| `interfaces/http/` | `interfaces/`, `application/`, `domain/`, npm | `infrastructure/`, `pg` |

Solo la raíz de composición (`server/src/app.js`) y los CLIs (`index.js`, `migrate.js`, `seed.js`, `crearUsuario.js`) conectan las capas.

### Qué va en cada carpeta

- **`domain/`**: reglas del negocio sin dependencias.
  - `producto.js`: entidad `Producto`, normalización del SKU y unicidad sin distinguir mayúsculas (`claveSku`, `mismoSku`). `Producto.aplicarMovimiento()` hace cumplir que **el stock nunca queda negativo**.
  - `movimiento.js`: tipos (`entrada`/`salida`), cantidad válida, máximo entero y `delta`.
  - `reabastecimiento.js`: stock mínimo opcional (`minimoValido`, `normalizarStockMinimo`), la regla "por reabastecer" (stock en o por debajo del mínimo), las unidades faltantes y el orden por urgencia (`compararUrgencia`, `ordenarPorUrgencia`: menor cobertura stock/mínimo, más faltantes, SKU). `Producto` expone `stockMinimo` y `porReabastecer`.
  - `fecha.js`: fecha real y fecha futura.
  - `carga.js`: `validarFilasCarga()`, la validación completa de una carga masiva (cantidades, SKU vacío o inexistente, SKUs repetidos que se suman, stock contra el total, stock mínimo opcional válido y sin valores distintos por SKU), y sus límites (`MAX_FILAS`, `MAX_BYTES`).
  - `usuario.js`: reglas de las cuentas: nombre (normalizado y único sin distinguir mayúsculas), contraseña (de 10 a 256 caracteres, distinta del usuario) y rol.
  - `permisos.js`: roles (`admin`, `operador`), nombres de los permisos y qué permisos tiene cada rol (`permisosDe`, `puede`).
  - `errores.js`: `ErrorDominio` y sus tipos `ErrorValidacion`, `NoEncontrado`, `Conflicto`, `NoAutenticado` y `SinPermiso`. Llevan código y mensaje, nunca un estado HTTP.
- **`application/`**: casos de uso que orquestan el dominio a través de puertos.
  - `catalogo.js`: categorías y productos (alta, consulta, edición y baja).
  - `movimientos.js`: registrar un movimiento.
  - `cargas.js`: plantilla, vista previa y aplicación de una carga masiva. Al aplicar, fija los stocks mínimos del archivo en la misma transacción que los movimientos.
  - `dashboard.js`: unidades por categoría, alta rotación, estancados y productos por reabastecer (el repositorio filtra en SQL y el caso de uso ordena con `ordenarPorUrgencia`).
  - `autenticacion.js`: iniciar sesión (con hash señuelo si el usuario no existe), sesión actual con vencimiento a las 8 horas, cerrar sesión, crear usuario y `autorizar(usuario, permiso)`.
  - `puertos.js`: contratos (JSDoc) de lo que los casos de uso necesitan: repositorios (también de usuarios y sesiones), unidad de trabajo, reloj (`hoy` y `ahora`), hasher, generador de tokens, lector de archivos y validador de entrada.
  - `movimientos.js` y `cargas.js` reciben el autor como segundo argumento (`{ usuarioId }`) y lo guardan en cada movimiento.
- **`infrastructure/`**: implementaciones concretas de los puertos.
  - `repositorios/`: SQL de PostgreSQL. `index.js` crea todos los repositorios ligados al pool o a una transacción. `usuarios.js` y `sesiones.js` guardan las cuentas y las sesiones (solo la huella del token).
  - `db/pool.js`: pool de conexiones. `db/unidadDeTrabajo.js`: transacciones. `db/migraciones.js`: runner de migraciones.
  - `archivos/leerArchivo.js`: lectores de CSV y Excel.
  - `reloj.js`: fecha de hoy en `TZ_NEGOCIO`. `config.js`: variables de entorno.
  - `seed/sembrar.js`: datos de ejemplo.
  - `seguridad/hasherArgon2.js`: hash y verificación argon2id. `seguridad/tokens.js`: tokens de sesión aleatorios y su huella SHA-256.
- **`interfaces/http/`**: el borde HTTP.
  - `crearApp.js`: arma Express en este orden: helmet, login público, sesión y permiso en todo `/api`, parser JSON (100 KB, o 5 MB para `cargas/aplicar`) y routers. `rutas/`: un router por recurso, que solo traduce petición → caso de uso → respuesta.
  - `sesion.js`: middleware `requiereSesion` (deja el usuario en `req.usuario`), `autorizarRuta`, límite de intentos de login y las rutas `/api/sesion`. `cookies.js`: lectura de la cookie `sesion`.
  - `permisosRutas.js`: la tabla de qué permiso exige cada método y ruta. Una ruta nueva debe agregarse aquí.
  - `esquemas.js`: esquemas zod que validan la forma de la entrada y producen los mensajes de los 400.
  - `errores.js`: traduce los errores a `{ error: { codigo, mensaje, detalles? } }` con su estado: validación → 400, sin sesión → 401, sin permiso → 403, no encontrado → 404, conflicto → 409. Un error no previsto responde 500 sin detalles.

### Recorrido de una petición: registrar un movimiento

`POST /api/movimientos { "sku": "CAM-001", "tipo": "salida", "cantidad": 3 }` con la cookie `sesion`.

0. **Sesión y permiso.** `interfaces/http/sesion.js` → `requiereSesion` lee la cookie y llama a `autenticacion.sesionActual(token)`. Este caso de uso busca la huella del token entre las sesiones vigentes según `reloj.ahora()`; si no hay sesión, responde 401. Después, `autorizarRuta` busca en `permisosRutas.js` el permiso de `POST /api/movimientos` (`movimientos.registrar`) y llama a `autenticacion.autorizar()`; si el rol no lo tiene, responde 403. Todo esto ocurre antes de leer el cuerpo.
1. **`interfaces/http/rutas/movimientos.js`** valida la forma con `esquemas.movimiento` (zod). Si falla, `errores.js` responde 400.
2. Llama a **`application/movimientos.js` → `registrarMovimiento()`**, que toma la fecha del reloj si no viene y abre una unidad de trabajo (`uow.ejecutar`).
3. Dentro de la transacción, **`infrastructure/repositorios/productos.js` → `bloquearPorSku()`** hace `SELECT ... FOR UPDATE` y devuelve un `Producto`. Si no existe, el caso de uso lanza `NoEncontrado` (404).
4. **`domain/producto.js` → `producto.aplicarMovimiento('salida', 3)`** calcula el nuevo stock. Si quedaría negativo, lanza `Conflicto('STOCK_INSUFICIENTE')` (409) y la transacción se revierte.
5. El caso de uso guarda el stock (`guardarStock`) e inserta el movimiento (`movimientos.insertar`). La unidad de trabajo hace commit.
6. La ruta responde 201 con `{ movimiento, stock }`. El autor (`req.usuario.id`) lo pasa la ruta al caso de uso; nunca sale del cuerpo de la petición.

Como la fila del producto queda bloqueada desde el paso 3 hasta el commit, dos salidas simultáneas se ejecutan una tras otra y la segunda ve el stock ya descontado. El `CHECK (stock >= 0)` de la tabla es una segunda barrera.

### Dónde agregar algo nuevo

- **Una regla del negocio** (por ejemplo, un stock máximo por categoría) va en `domain/`, con tests sin base de datos en `server/test/dominio/`.
- **Una operación nueva** va como caso de uso en `application/`. Si necesita datos nuevos, agrega el método al contrato en `puertos.js` y su implementación en `infrastructure/repositorios/`.
- **Una ruta nueva** va en `interfaces/http/rutas/`, con su esquema en `esquemas.js`, y se conecta en `crearApp.js`. Su permiso va en `interfaces/http/permisosRutas.js`, y un caso en `server/test/permisos.test.js`. Sin regla, la ruta solo exige sesión.
- **Un permiso o un rol nuevo** va en `domain/permisos.js`; el cliente lo recibe en la sesión.
- **Una dependencia nueva** (por ejemplo, otro lector de archivos) se implementa en `infrastructure/` y se inyecta en `server/src/app.js`.

### Excepciones conscientes

- **Códigos de PostgreSQL en el borde HTTP.** `interfaces/http/errores.js` traduce `23505`, `23514`, `23503` y `22003` a 409. Es una red de seguridad ante carreras que pasen las validaciones previas. Los reconoce por su código (texto), sin importar `pg`.
- **SQL del dashboard en el repositorio.** Las consultas de rotación y estancados son agregaciones: el SQL es la consulta y no hay reglas de dominio que extraer. `application/dashboard.js` solo aporta la fecha del reloj y el total.
- **La forma de la entrada se valida con zod en el borde**, porque produce los mensajes de error del contrato. El dominio vuelve a comprobar sus invariantes sin zod. Para conservar el orden de las comprobaciones (por ejemplo, "el stock no es editable" antes que "falta el nombre"), el alta y la edición de productos reciben el validador del borde como parámetro.

## Frontend (`client/src/`)

```
client/src/
├── main.jsx, App.jsx, estilos.css   # arranque, rutas (dentro de <Layout>) y estilos
├── api/                             # única capa que habla con el servidor
│   ├── cliente.js                   # pedir() (fetch), ErrorApi y alNoAutenticado()
│   ├── categorias.js, productos.js, movimientos.js, cargas.js, dashboard.js, sesion.js
│   └── index.js                     # export const api = { ... }, ErrorApi, URL_PLANTILLA
├── compartido/                      # piezas comunes, sin api/ ni features/
│   ├── sesion.js                    # SesionContexto, useSesion() y PERMISOS
│   ├── RequierePermiso.jsx          # muestra la pantalla solo con el permiso
│   ├── Layout.jsx                   # marco: Encabezado + <main> + PiePagina (sinNavegacion en el login)
│   ├── Encabezado.jsx               # marca, navegación, menú móvil y espacio del usuario
│   ├── PiePagina.jsx                # "Inventario © 2026 · v1.0.0"
│   ├── version.js                   # VERSION_APP (inyectada por Vite)
│   └── Aviso.jsx, Campo.jsx, formato.js, fechas.js
└── features/
    ├── productos/    ProductosLista.jsx, ProductoForm.jsx
    ├── movimientos/  Movimientos.jsx
    ├── cargas/       CargaMasiva.jsx
    ├── dashboard/    Dashboard.jsx, GraficoBarras.jsx, CampoDias.jsx
    └── sesion/       ProveedorSesion.jsx, Login.jsx, MenuUsuario.jsx
```

**Reglas:**
- Solo `api/` usa `fetch` o rutas `/api`. Las features importan `api/index.js`, nunca un módulo interno de `api/`.
- Una feature puede importar `api/` y `compartido/`, nunca otra feature. Si dos features necesitan lo mismo, va a `compartido/`.
- `compartido/` no importa `features/` ni `api/`: sus componentes son genéricos y reciben por props lo que necesitan.
- Una pantalla nueva va en su feature y se registra en `App.jsx`. Una llamada nueva al servidor va en el módulo de su recurso dentro de `api/` y se agrega al objeto `api` de `api/index.js`.

### Marco de la aplicación

`App.jsx` envuelve las rutas en `<Layout>`, que pinta el encabezado fijo, el contenido y el pie en todas las páginas.

- **Navegación:** las secciones están en `SECCIONES`, dentro de `Encabezado.jsx`, cada una con el permiso que exige; solo se muestran las que el rol puede ver. Una sección nueva se agrega ahí, con su permiso, y su ruta en `App.jsx`. `NavLink` marca la activa con `class="active"` y `aria-current="page"`. Solo Dashboard usa `end`, para que las subrutas (por ejemplo, `/productos/nuevo`) resalten su sección.
- **Usuario conectado:** `Layout` acepta un prop `usuario` (cualquier nodo React), que se muestra a la derecha del encabezado. `App.jsx` pasa `<MenuUsuario />` (nombre, rol y Cerrar sesión).
- **Celular:** bajo 760 px la navegación se pliega en un menú hamburguesa (botón con `aria-expanded`). Se cierra al navegar o con Escape. Las tablas van dentro de `<div className="tabla-contenedor">`, que se desplaza en horizontal: envuelve así cualquier tabla nueva.
- **Versión:** sale del campo `version` del `package.json` raíz. `client/vite.config.js` la inyecta al compilar como `__VERSION_APP__` y `compartido/version.js` la exporta como `VERSION_APP`. Para publicar una versión nueva se cambia ese campo, a mano o con `npm version <patch|minor|major> --no-git-tag-version` en la raíz.
- **Estilos:** `estilos.css` define las variables de diseño en `:root` (colores, radios, espaciado). Úsalas en lugar de colores sueltos. La paleta de `.grafico` está validada para daltonismo y contraste: no se cambia.

### Sesión en el cliente

- **`features/sesion/ProveedorSesion.jsx`** envuelve la aplicación en `App.jsx`. Al iniciar consulta `api.sesionActual()`. Sin sesión, muestra `Login` dentro de `<Layout sinNavegacion>` en la misma URL, así que tras entrar el usuario queda en la página que pidió. Con sesión, provee `SesionContexto` con `usuario`, `puede(permiso)` y `cerrarSesion()`.
- **Sesión vencida:** `api/cliente.js` avisa de cualquier 401 a quien se haya suscrito con `alNoAutenticado()`, salvo en las llamadas de sesión. El proveedor se suscribe y vuelve al login con "Tu sesión venció. Vuelve a iniciar sesión.". Así `api/` no conoce React y `compartido/` no llama a la API.
- **Ocultar lo que el rol no puede:** las features usan `useSesion().puede(PERMISOS.X)`. Por ejemplo, `ProductosLista` oculta Nuevo, Editar y Eliminar. `App.jsx` envuelve las pantallas protegidas en `<RequierePermiso permiso={…}>`. Es solo comodidad: la API también responde 403.
- Sin proveedor (componentes probados por separado), `useSesion()` permite todo, así los tests de una feature no necesitan una sesión.

## Cómo se hacen cumplir las reglas

- **`server/test/arquitectura.test.js`** recorre los `import` de `server/src` y falla si una capa importa lo que no debe, según la tabla de arriba. Además prohíbe explícitamente que `domain/` y `application/` importen `node:crypto`, argon2, bcrypt, helmet o express-rate-limit.
- **`server/test/permisos.test.js`** recorre todas las rutas de la API sin sesión (401), como operador (403 en lo que no puede) y como admin.
- **`client/test/arquitectura.test.js`** falla si un archivo fuera de `src/api/` usa `fetch` o una ruta `/api`, si una feature importa otra, si una feature importa un módulo interno de `api/` o si `compartido/` importa `features/` o `api/`.

Ambos se ejecutan con `npm test`.
