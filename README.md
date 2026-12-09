# Inventario de ropa

Sistema de inventario con catálogo de productos por categoría (telas, camisas, pantalones, zapatos, sombreros) y registro de movimientos de stock.

- **Frontend:** React + Vite (`client/`)
- **API:** Node + Express (`server/`)
- **Base de datos:** PostgreSQL 16

El stock de un producto nunca se edita directamente: empieza en 0 y solo cambia registrando movimientos de **entrada** (carga) o **salida** (descarga). Una salida que dejaría el stock en negativo se rechaza.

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

## Uso

```bash
npm run dev
```

Levanta la API en http://localhost:3001 y la interfaz en http://localhost:5173. Vite reenvía las llamadas a `/api` hacia la API.

- **Productos:** listar y filtrar por categoría, crear, editar nombre y categoría, y eliminar. Solo se puede eliminar un producto sin movimientos.
- **Movimientos:** elegir un producto por SKU, ver su stock, registrar entradas y salidas, y ver su historial.

Los movimientos no se editan ni se borran. Para corregir un error, registra un movimiento del tipo contrario.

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

Los errores responden con `{ "error": { "codigo", "mensaje", "detalles"? } }`: 400 para datos inválidos, 404 si no existe el recurso y 409 para conflictos (SKU duplicado, stock insuficiente, producto con movimientos).
