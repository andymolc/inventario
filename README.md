# Inventario de ropa

Sistema de inventario con catálogo de productos por categoría (telas, camisas, pantalones, zapatos, sombreros), registro de movimientos de stock, carga masiva desde CSV o Excel y un dashboard de inicio.

- **Frontend:** React + Vite (`client/`)
- **API:** Node + Express (`server/`)
- **Base de datos:** PostgreSQL 16

El stock de un producto nunca se edita directamente: empieza en 0 y solo cambia registrando movimientos de **entrada** (carga) o **salida** (descarga). Una salida que dejaría el stock en negativo se rechaza.

Se entra con usuario y contraseña. Hay dos roles: **admin** (todo) y **operador** (consulta, registra movimientos y ve el dashboard; no edita ni elimina productos ni hace cargas masivas). Cada movimiento guarda quién lo registró.

La organización del código (capas del backend, features del frontend y sus reglas de dependencia) está en [docs/arquitectura.md](docs/arquitectura.md). Las medidas de seguridad y lo que falta para producción están en [docs/seguridad.md](docs/seguridad.md).

## Requisitos

- Node.js 22 o superior
- PostgreSQL 16

## Instalación local (macOS con Homebrew)

1. Instalar y arrancar PostgreSQL 16:

   ```bash
   brew install postgresql@16
   brew services start postgresql@16
   ```

   Si `createdb` o `psql` no se encuentran, agrega PostgreSQL al `PATH`:

   ```bash
   echo 'export PATH="$(brew --prefix postgresql@16)/bin:$PATH"' >> ~/.zshrc && source ~/.zshrc
   ```

2. Crear las bases de desarrollo y de pruebas:

   ```bash
   createdb inventario
   createdb inventario_test
   ```

3. Instalar las dependencias:

   ```bash
   npm install
   ```

4. Configurar las variables de entorno:

   ```bash
   cp .env.example .env
   ```

   | Variable | Uso | Valor de ejemplo |
   |---|---|---|
   | `DATABASE_URL` | Base de desarrollo | `postgres://usuario@localhost:5432/inventario` |
   | `DATABASE_URL_TEST` | Base de pruebas (se vacía en cada ejecución de tests) | `postgres://usuario@localhost:5432/inventario_test` |
   | `PORT` | Puerto de la API | `3001` |
   | `TZ_NEGOCIO` | Zona horaria que define qué día es "hoy" para los movimientos | `America/Bogota` |
   | `COOKIE_SEGURA` | Opcional. Cookie de sesión solo por HTTPS; por defecto `true` con `NODE_ENV=production` y `false` en desarrollo | `true` |

   Cambia `usuario` por tu usuario de macOS (el que crea Homebrew en PostgreSQL).

5. Crear las tablas y las categorías iniciales:

   ```bash
   npm run migrate
   ```

6. Crear el primer administrador. El comando pide usuario y contraseña (mínimo 10 caracteres) por consola; no hay cuentas por defecto:

   ```bash
   npm run crear-admin
   ```

   Para crear operadores (u otros administradores) usa `npm run crear-usuario`, que pide además el rol.

7. Opcional: cargar datos de ejemplo para ver el dashboard con información (ver [Datos de ejemplo](#datos-de-ejemplo)):

   ```bash
   npm run seed
   ```

## Uso

```bash
npm run dev
```

Levanta la API en http://localhost:3001 y la interfaz en http://localhost:5173. Vite reenvía las llamadas a `/api` hacia la API.

Al abrir la interfaz se pide iniciar sesión. La sesión dura 8 horas desde el login; al vencer, la aplicación vuelve a pedir usuario y contraseña. El encabezado muestra el usuario conectado, su rol y el botón **Cerrar sesión**. Cada rol ve solo lo que puede hacer.

- **Dashboard** (`/`): unidades por categoría y total general, productos por reabastecer, alta rotación y productos estancados.
- **Productos** (`/productos`): listar y filtrar por categoría, crear, editar nombre, categoría y stock mínimo, y eliminar (solo admin). Solo se puede eliminar un producto sin movimientos. Los productos por reabastecer se ven en rojo con la etiqueta "Por reabastecer".
- **Movimientos** (`/movimientos`): elegir un producto por SKU, ver su stock, registrar entradas y salidas, y ver su historial con el usuario que registró cada movimiento ("—" en los anteriores al login).
- **Carga masiva** (`/cargas`): registrar muchas entradas o salidas desde un archivo (solo admin).

Los movimientos no se editan ni se borran. Para corregir un error, registra un movimiento del tipo contrario.

### Dashboard

- **Unidades por categoría:** suma del stock actual de los productos de cada categoría, en tarjetas y en un gráfico de barras, más el total general.
- **Por reabastecer:** productos con stock mínimo cuyo stock está en o por debajo de él, con las unidades que faltan. Se ordenan por urgencia: primero la menor cobertura (stock dividido por el mínimo; los de stock 0 arriba), luego los que más unidades necesitan y luego por SKU. El stock mínimo es opcional, lo fija un admin y nunca cambia el stock.
- **Alta rotación:** los 10 productos con más unidades de salida en los últimos N días, contando hoy (30 por defecto). Empates por SKU.
- **Estancados (candidatos a oferta):** productos con stock mayor que 0 y sin salidas en los últimos M días o más (60 por defecto). Si un producto nunca tuvo salidas, los días se cuentan desde su primer movimiento, así que un producto recién ingresado no aparece.
- N y M se cambian en la pantalla (de 1 a 365) y quedan en la dirección de la página, por ejemplo `/?rotacion=7&estancados=90`.
- "Hoy" se calcula en la zona horaria de `TZ_NEGOCIO`.

### Carga masiva

1. Elige **Carga** (entrada) o **Descarga** (salida) y la fecha de los movimientos (hoy por defecto, nunca futura).
2. Sube un archivo y pulsa **Vista previa**. Nada se modifica todavía.
3. Revisa la tabla: cada fila muestra el producto, el stock actual y el resultante, y sus errores o avisos.
4. Si no hay errores, pulsa **Aplicar carga**. Todos los movimientos se registran en una sola transacción: o entran todos o ninguno.

**Formato del archivo**

- CSV (separado por coma o punto y coma, UTF-8) o Excel `.xlsx` (se lee la primera hoja). El `.xls` antiguo no se acepta.
- Una fila de encabezado con las columnas `sku` y `cantidad`. No distinguen mayúsculas ni espacios, las columnas extra se ignoran y las filas vacías se descartan.
- Columna opcional `stock_minimo` (también "Stock mínimo"), en Carga y en Descarga: un entero mayor o igual que 0 fija el stock mínimo del producto al aplicar la carga; una celda vacía no lo cambia. Si un SKU se repite, sus filas deben indicar el mismo mínimo. La plantilla no la incluye.
- Hasta 2 MB y 5000 filas de datos.
- **Descargar plantilla** baja `plantilla-carga.csv` lista para completar.

**Errores (bloquean la carga completa):** SKU vacío o inexistente; cantidad vacía, no entera o menor o igual que 0; en una Descarga, cantidad total del SKU mayor que su stock; stock mínimo no entero o negativo, o distinto en las filas de un mismo SKU.

**SKU repetido (aviso, no error):** si un SKU aparece en varias filas, sus cantidades se suman en un solo movimiento. En una Descarga, el stock se valida contra ese total.

Si el stock cambia entre la vista previa y la aplicación (por ejemplo, alguien registró una salida), la carga se vuelve a validar y, si alguna fila ya no alcanza, se rechaza entera y se muestran las filas que fallan.

### Datos de ejemplo

```bash
npm run seed            # carga ~30 productos y movimientos de los últimos 90 días
npm run seed -- --reset # BORRA productos y movimientos de la base de desarrollo y vuelve a sembrar
```

- Escribe solo en `DATABASE_URL` (la base de desarrollo). No se ejecuta con `NODE_ENV=test` ni `production`.
- Si ya hay productos se detiene sin cambiar nada, salvo que uses `--reset`.
- Los datos son siempre los mismos (semilla fija) e incluyen productos de alta rotación, estancados, agotados y recién ingresados, y algunos con stock mínimo (unos por reabastecer y otros no). El stock de cada producto es igual a sus entradas menos sus salidas.

### Variantes de talla y color

Cada variante es un producto con su propio SKU, su propio stock y sus propios movimientos. Se recomienda una convención como `MODELO-TALLA-COLOR`:

| SKU | Producto |
|---|---|
| `CAM-001-M-BLA` | Camisa Oxford, talla M, blanca |
| `CAM-001-L-NEG` | Camisa Oxford, talla L, negra |

El sistema no valida el formato del SKU: solo exige que sea único, sin distinguir mayúsculas.

## Pruebas

```bash
npm test
```

Ejecuta los tests de la API (contra `inventario_test`, que debe existir) y los del frontend. Los tests crean sus propias cuentas (`admin-test` y `operador-test`) con contraseñas aleatorias en cada ejecución.

## Migraciones

```bash
npm run migrate          # aplica las migraciones pendientes
npm run migrate down     # revierte la última migración
```

## API

Toda la API exige sesión, salvo el login. Sin sesión responde **401** y, sin el permiso del rol, **403**. La tabla de permisos por ruta está en [docs/seguridad.md](docs/seguridad.md#roles-y-permisos).

| Método | Ruta | Uso |
|---|---|---|
| POST | `/api/sesion` | Iniciar sesión `{ usuario, contrasena }`: fija la cookie `sesion` y devuelve `{ usuario: { nombre, rol, permisos } }`. 401 si las credenciales son incorrectas, 429 tras 5 fallos en 15 minutos |
| GET | `/api/sesion` | Usuario conectado |
| DELETE | `/api/sesion` | Cerrar sesión (204) |
| GET | `/api/categorias` | Listar categorías |
| GET | `/api/productos?categoriaId=` | Listar productos, con filtro opcional |
| GET | `/api/productos/:sku` | Obtener un producto |
| POST | `/api/productos` | Crear `{ sku, nombre, categoriaId, stockMinimo? }` |
| PATCH | `/api/productos/:sku` | Editar `{ nombre?, categoriaId?, stockMinimo? }` (`stockMinimo: null` quita el mínimo). Los productos se devuelven con `stockMinimo` y `porReabastecer` |
| DELETE | `/api/productos/:sku` | Eliminar (409 si tiene movimientos) |
| GET | `/api/productos/:sku/movimientos` | Historial, del más reciente al más antiguo |
| POST | `/api/movimientos` | Registrar `{ sku, tipo: "entrada" \| "salida", cantidad, fecha? }`; el autor es el usuario de la sesión |
| GET | `/api/cargas/plantilla` | Descargar `plantilla-carga.csv` |
| POST | `/api/cargas/vista-previa` | `multipart/form-data` con `archivo`, `tipo` y `fecha?`; devuelve filas, errores, avisos y resumen sin modificar nada |
| POST | `/api/cargas/aplicar` | Aplicar `{ tipo, fecha?, filas: [{ fila, sku, cantidad, stockMinimo? }] }` (409 `CARGA_CON_ERRORES` si alguna fila falla) |
| GET | `/api/dashboard/categorias` | Unidades por categoría y total general |
| GET | `/api/dashboard/rotacion?dias=30` | Top 10 de alta rotación |
| GET | `/api/dashboard/estancados?dias=60` | Productos estancados |
| GET | `/api/dashboard/reabastecer` | Productos por reabastecer en orden de urgencia, con `faltantes`, y el `total` |

Los errores responden con `{ "error": { "codigo", "mensaje", "detalles"? } }`: 400 para datos inválidos, 401 sin sesión, 403 sin permiso, 404 si no existe el recurso, 409 para conflictos (SKU duplicado, stock insuficiente, producto con movimientos), 413 si el cuerpo es demasiado grande y 429 tras demasiados intentos de login. Un error interno responde 500 sin detalles.
