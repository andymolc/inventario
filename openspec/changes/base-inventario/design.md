# Diseño

## Contexto

El repositorio está vacío salvo por `openspec/`: es un proyecto nuevo. El stack ya está definido (React con Vite, Node con Express, PostgreSQL). El motivo está en proposal.md y los requisitos en `specs/catalogo-productos` y `specs/movimientos-stock`. La restricción central del diseño es que el stock solo cambia por movimientos y nunca queda negativo, aun con peticiones simultáneas.

Entorno local: PostgreSQL 16 instalado con Homebrew (sin Docker). Las bases `inventario` (desarrollo) e `inventario_test` (pruebas) ya existen en el equipo de desarrollo.

## Objetivos / No objetivos

**Objetivos:**
- Estructura de proyecto simple con frontend y backend separados, fácil de levantar en local.
- Garantizar en la base de datos (no solo en la API) que el stock no sea negativo y que el SKU sea único.
- Registrar un movimiento y actualizar el stock en una sola operación atómica.

**No objetivos:**
- Autenticación, roles o auditoría de usuario en los movimientos.
- Paginación del listado de productos y del historial (volúmenes bajos en esta etapa).
- Despliegue a producción; solo entorno local y de pruebas.

## Decisiones

### 1. Estructura: carpetas `client/` y `server/` con workspaces de npm
Un `package.json` raíz con workspaces `client` y `server` y scripts para levantar ambos. Vite redirige `/api` al servidor Express en desarrollo, así no hace falta configurar CORS.
- *Alternativa:* dos repositorios. Se descarta: agrega coordinación sin beneficio en un proyecto de este tamaño.

### 2. Modelo de datos

```
categorias  (id serial PK, nombre text UNIQUE NOT NULL)
productos   (id serial PK, sku text NOT NULL, nombre text NOT NULL,
             categoria_id int NOT NULL FK -> categorias,
             stock int NOT NULL DEFAULT 0 CHECK (stock >= 0),
             creado_en timestamptz, actualizado_en timestamptz)
             UNIQUE INDEX ON lower(sku)
movimientos (id serial PK, producto_id int NOT NULL FK -> productos ON DELETE RESTRICT,
             tipo text NOT NULL CHECK (tipo IN ('entrada','salida')),
             cantidad int NOT NULL CHECK (cantidad > 0),
             fecha date NOT NULL, creado_en timestamptz NOT NULL DEFAULT now())
```

- `fecha` es el día del movimiento que indica el usuario. `creado_en` desempata el orden del historial cuando hay varios movimientos el mismo día.
- El índice único sobre `lower(sku)` hace que la unicidad no distinga mayúsculas. El SKU se guarda tal como lo escribió el usuario (sin espacios al inicio y al final).
- `ON DELETE RESTRICT` respalda en la base la regla de no eliminar productos con movimientos. La API lo comprueba antes para devolver un mensaje claro.
- Las categorías se cargan en la migración inicial.

### 3. Stock guardado en `productos.stock`, no calculado al vuelo
Se guarda el stock en una columna y se actualiza en la misma transacción que inserta el movimiento. Leer el stock es una lectura simple, y el `CHECK (stock >= 0)` impide un stock negativo a nivel de base.
- *Alternativa:* calcular `SUM(entradas) - SUM(salidas)` en cada lectura. Es siempre coherente, pero cada listado cuesta más y validar "no negativo" con concurrencia exige bloqueos explícitos. Se descarta.
- La coherencia entre la columna y el historial (requisito "Stock solo cambia por movimientos") se cubre con un test que compara ambos valores.

### 4. Registro atómico con UPDATE condicional
En una transacción:
1. `UPDATE productos SET stock = stock + :delta WHERE lower(sku) = lower(:sku) AND stock + :delta >= 0 RETURNING id, stock` (con `delta` negativo para las salidas).
2. Si no devuelve fila, se distingue entre "no existe el SKU" (404) y "stock insuficiente" (409, con el stock disponible) con una consulta aparte, y se hace rollback.
3. Si devuelve fila, `INSERT` del movimiento y commit.

El UPDATE toma un bloqueo de fila, así que dos salidas simultáneas para el mismo producto se ejecutan una tras otra y la segunda ve el stock ya descontado.
- *Alternativa:* `SELECT ... FOR UPDATE` y luego validar en JavaScript. Funciona igual, pero hace más viajes a la base y tiene más código. El `CHECK` queda como segunda barrera en ambos casos.

### 5. La API rechaza `stock` y `sku` donde no corresponden
La validación de entrada usa esquemas con `zod`. El alta acepta `sku`, `nombre`, `categoriaId` y solo admite `stock` si vale 0. La edición acepta `nombre` y `categoriaId`; si llega `stock` o un `sku` distinto se responde 400 con un mensaje explícito, como piden los escenarios. La edición se hace con `PATCH`.

### 6. Contrato de la API REST
| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/categorias` | Listar categorías |
| GET | `/api/productos?categoriaId=` | Listar productos, con filtro opcional |
| GET | `/api/productos/:sku` | Obtener un producto |
| POST | `/api/productos` | Alta |
| PATCH | `/api/productos/:sku` | Edición |
| DELETE | `/api/productos/:sku` | Baja |
| GET | `/api/productos/:sku/movimientos` | Historial |
| POST | `/api/movimientos` | Registrar un movimiento `{ sku, tipo, cantidad, fecha? }` |

Errores con formato único `{ error: { codigo, mensaje, detalles? } }`, usando 400 para validación, 404 para recursos inexistentes y 409 para conflictos (SKU duplicado, stock insuficiente, producto con movimientos). Un middleware traduce los errores de Postgres `23505` (único) y `23514` (check) a 409, por si una carrera pasa la validación previa.

### 7. Fecha del movimiento
Se valida como `YYYY-MM-DD`, no posterior a la fecha actual. Si falta, se usa la fecha actual. La "fecha actual" se calcula en la zona horaria del negocio, `America/Bogota`, definida en la variable de entorno `TZ_NEGOCIO`, para no rechazar movimientos válidos cerca de medianoche.

### 8. Frontend
React con React Router y tres vistas: lista de productos (con filtro por categoría y acciones editar y eliminar), formulario de alta y edición, y pantalla de movimientos (selector de SKU, nombre y stock actual, formulario e historial). Se usa `fetch` con un pequeño cliente de API, sin librería de estado global. El mensaje de error del servidor se muestra tal cual y el formulario conserva lo ingresado.

### 9. Migraciones y pruebas
- Migraciones con `node-pg-migrate`, en archivos versionados dentro de `server/migrations`.
- Backend: `vitest` y `supertest` contra la base de pruebas `inventario_test` (`DATABASE_URL_TEST`), que ya existe. Los tests aplican las migraciones y la limpian entre tests, pero no la crean. Se incluye un test de concurrencia para las salidas simultáneas.
- Frontend: `vitest` y Testing Library para la pantalla de movimientos.

### 10. Variantes (talla/color): un SKU por variante
Cada variante de talla o color es un producto con su propio SKU (por ejemplo `CAM-001-M-BLA` y `CAM-001-L-NEG`), con su propio stock y sus propios movimientos. No se agregan tablas de variantes ni de atributos: el modelo de la decisión 2 queda igual. El formato del SKU es una convención recomendada que el sistema no valida.
- *Alternativa:* tablas `variantes` o `atributos` asociadas al producto. Se descarta: suman complejidad al modelo, a la API y a las pantallas sin que esta etapa lo necesite.

## Riesgos / Compromisos

- [La columna `stock` puede desincronizarse del historial si alguien edita la base a mano] → El único camino de escritura es la transacción del punto 4. Un test de coherencia lo verifica, y queda pendiente un script de verificación (fuera de este cambio).
- [Comparar SKU con `lower()` en cada consulta] → El índice funcional sobre `lower(sku)` cubre las búsquedas.
- [Sin autenticación, cualquiera con acceso a la red puede registrar movimientos] → Aceptado en esta etapa: uso local. Se deja anotado para un cambio futuro.
- [Con un SKU por variante no se puede ver el stock total de un modelo sumando sus tallas y colores] → Aceptado en esta etapa. La convención de SKU permite agruparlos más adelante sin cambiar los datos.
- [Movimientos inmutables obligan a corregir con contramovimientos] → Es intencional, para conservar la trazabilidad. La pantalla lo explica.

## Plan de migración

Proyecto nuevo, sin datos previos. Para levantarlo en macOS: instalar PostgreSQL con `brew install postgresql@16`, arrancarlo con `brew services start postgresql@16`, crear las bases con `createdb inventario` y `createdb inventario_test` (ya hechos en el equipo actual), copiar `.env.example` a `.env`, ejecutar `npm run migrate` (crea las tablas y las categorías) y luego `npm run dev`. Para revertir: `npm run migrate down`.
