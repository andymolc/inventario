# Inventario de ropa

Sistema de inventario con catálogo de productos por categoría (telas, camisas, pantalones, zapatos, sombreros), registro de movimientos de stock, carga masiva desde CSV o Excel y un dashboard de inicio.

- **Frontend:** React + Vite (`client/`)
- **API:** Node + Express (`server/`)
- **Base de datos:** PostgreSQL 16

El stock de un producto nunca se edita directamente: empieza en 0 y solo cambia registrando movimientos de **entrada** (carga) o **salida** (descarga). Una salida que dejaría el stock en negativo se rechaza.

La organización del código (capas del backend, features del frontend y sus reglas de dependencia) está en [docs/arquitectura.md](docs/arquitectura.md).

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

   Cambia `usuario` por tu usuario de macOS (el que crea Homebrew en PostgreSQL).

5. Crear las tablas y las categorías iniciales:

   ```bash
   npm run migrate
   ```

6. Opcional: cargar datos de ejemplo para ver el dashboard con información (ver [Datos de ejemplo](#datos-de-ejemplo)):

   ```bash
   npm run seed
   ```

## Uso

```bash
npm run dev
```

Levanta la API en http://localhost:3001 y la interfaz en http://localhost:5173. Vite reenvía las llamadas a `/api` hacia la API.

- **Dashboard** (`/`): unidades por categoría y total general, alta rotación y productos estancados.
- **Productos** (`/productos`): listar y filtrar por categoría, crear, editar nombre y categoría, y eliminar. Solo se puede eliminar un producto sin movimientos.
- **Movimientos** (`/movimientos`): elegir un producto por SKU, ver su stock, registrar entradas y salidas, y ver su historial.
- **Carga masiva** (`/cargas`): registrar muchas entradas o salidas desde un archivo.

Los movimientos no se editan ni se borran. Para corregir un error, registra un movimiento del tipo contrario.

### Dashboard

- **Unidades por categoría:** suma del stock actual de los productos de cada categoría, en tarjetas y en un gráfico de barras, más el total general.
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
- Hasta 2 MB y 5000 filas de datos.
- **Descargar plantilla** baja `plantilla-carga.csv` lista para completar.

**Errores (bloquean la carga completa):** SKU vacío o inexistente; cantidad vacía, no entera o menor o igual que 0; en una Descarga, cantidad total del SKU mayor que su stock.

**SKU repetido (aviso, no error):** si un SKU aparece en varias filas, sus cantidades se suman en un solo movimiento. En una Descarga, el stock se valida contra ese total.

Si el stock cambia entre la vista previa y la aplicación (por ejemplo, alguien registró una salida), la carga se vuelve a validar y, si alguna fila ya no alcanza, se rechaza entera y se muestran las filas que fallan.

### Datos de ejemplo

```bash
npm run seed            # carga ~30 productos y movimientos de los últimos 90 días
npm run seed -- --reset # BORRA productos y movimientos de la base de desarrollo y vuelve a sembrar
```

- Escribe solo en `DATABASE_URL` (la base de desarrollo). No se ejecuta con `NODE_ENV=test` ni `production`.
- Si ya hay productos se detiene sin cambiar nada, salvo que uses `--reset`.
- Los datos son siempre los mismos (semilla fija) e incluyen productos de alta rotación, estancados, agotados y recién ingresados. El stock de cada producto es igual a sus entradas menos sus salidas.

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

Ejecuta los tests de la API (contra `inventario_test`, que debe existir) y los del frontend.

## Migraciones

```bash
npm run migrate          # aplica las migraciones pendientes
npm run migrate down     # revierte la última migración
```

## API

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/categorias` | Listar categorías |
| GET | `/api/productos?categoriaId=` | Listar productos, con filtro opcional |
| GET | `/api/productos/:sku` | Obtener un producto |
| POST | `/api/productos` | Crear `{ sku, nombre, categoriaId }` |
| PATCH | `/api/productos/:sku` | Editar `{ nombre?, categoriaId? }` |
| DELETE | `/api/productos/:sku` | Eliminar (409 si tiene movimientos) |
| GET | `/api/productos/:sku/movimientos` | Historial, del más reciente al más antiguo |
| POST | `/api/movimientos` | Registrar `{ sku, tipo: "entrada" \| "salida", cantidad, fecha? }` |
| GET | `/api/cargas/plantilla` | Descargar `plantilla-carga.csv` |
| POST | `/api/cargas/vista-previa` | `multipart/form-data` con `archivo`, `tipo` y `fecha?`; devuelve filas, errores, avisos y resumen sin modificar nada |
| POST | `/api/cargas/aplicar` | Aplicar `{ tipo, fecha?, filas: [{ fila, sku, cantidad }] }` (409 `CARGA_CON_ERRORES` si alguna fila falla) |
| GET | `/api/dashboard/categorias` | Unidades por categoría y total general |
| GET | `/api/dashboard/rotacion?dias=30` | Top 10 de alta rotación |
| GET | `/api/dashboard/estancados?dias=60` | Productos estancados |

Los errores responden con `{ "error": { "codigo", "mensaje", "detalles"? } }`: 400 para datos inválidos, 404 si no existe el recurso y 409 para conflictos (SKU duplicado, stock insuficiente, producto con movimientos).
