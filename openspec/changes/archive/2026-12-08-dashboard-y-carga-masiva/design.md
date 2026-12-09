# Diseño

## Contexto

Ya existe la base del inventario (specs `catalogo-productos` y `movimientos-stock`):
- API Express en `server/src/` con un router por recurso, validación con zod, errores con formato `{ error: { codigo, mensaje, detalles? } }` y transacciones con `conTransaccion` de `server/src/db.js`.
- El stock se guarda en `productos.stock`, con `CHECK (stock >= 0)`. `movimientos` tiene `fecha date`, `creado_en` y el índice `(producto_id, fecha DESC, creado_en DESC)`.
- La fecha actual del negocio sale de `hoyNegocio()` en `server/src/config.js` (`TZ_NEGOCIO=America/Bogota`).
- El frontend es React con React Router, un cliente `fetch` en `client/src/api.js` y los componentes `Aviso` y `Campo`. Los tests usan vitest, supertest contra `inventario_test` y Testing Library.

El motivo está en proposal.md y los requisitos en `specs/carga-masiva` y `specs/dashboard-inventario`.

## Objetivos / No objetivos

**Objetivos:**
- Que la carga masiva use las mismas garantías que un movimiento individual: stock nunca negativo aun con peticiones simultáneas, y todo o nada.
- Consultas del dashboard resueltas en SQL, con un solo viaje a la base por bloque.
- Un seed reproducible y coherente: el stock de cada producto es igual a entradas menos salidas.

**No objetivos:**
- Guardar las cargas como entidad propia (historial de archivos subidos).
- Caché o vistas materializadas para el dashboard (los volúmenes son bajos).
- Librería de gráficos.

## Decisiones

### 1. El servidor lee el archivo; la aplicación recibe filas en JSON
- `POST /api/cargas/vista-previa`: `multipart/form-data` con `archivo`, `tipo` y `fecha` opcional. Devuelve la vista previa.
- `POST /api/cargas/aplicar`: JSON `{ tipo, fecha?, filas: [{ fila, sku, cantidad }] }`, con las filas tal como las devolvió la vista previa. Vuelve a validar todo dentro de la transacción.

Así la lectura de CSV y Excel queda en un solo lugar (el servidor), el navegador no carga una librería de Excel y la aplicación no tiene que volver a subir el archivo.
- *Alternativa:* leer el archivo en el navegador. Se descarta porque obliga a enviar la librería de `.xlsx` al cliente y duplicar la validación.
- *Alternativa:* guardar la vista previa en el servidor con un id y aplicar por id. Se descarta porque necesita almacenamiento temporal y expiración, y de todos modos hay que revalidar.

### 2. Librerías: `multer` (en memoria), `csv-parse` y `exceljs`
- `multer` con `memoryStorage` y `limits.fileSize = 2 MB`: el archivo no toca el disco.
- `csv-parse` detecta el delimitador probando `,` y `;` sobre el encabezado, quita el BOM y recorta espacios.
- `exceljs` lee la primera hoja del `.xlsx`. Las celdas numéricas llegan como número, y las de texto o fórmula se convierten a texto o a su resultado.
- El formato se reconoce por extensión y contenido: los `.xlsx` empiezan con la firma ZIP `PK`. Cualquier otro formato se rechaza con 400 `FORMATO_NO_SOPORTADO`.
- *Alternativa:* `xlsx` (SheetJS) desde npm. Se descarta porque la versión publicada en npm (0.18.5) tiene vulnerabilidades conocidas. Durante la implementación se ejecuta `npm audit` y no se aceptan vulnerabilidades altas.
- `exceljs` 4.4.0 depende de `unzipper` 0.10 (vulnerabilidad alta de Zip Slip) y `uuid` 8. En el `package.json` raíz, `overrides` los fuerza a `unzipper` ^0.12.5 y `uuid` ^11.1.1. Con eso deja de funcionar el lector en streaming de exceljs (`stream.xlsx.WorkbookReader`), así que solo se usa `workbook.xlsx.load(buffer)`. Quedan avisos moderados de `glob` vía `archiver`, que exceljs usa solo para escribir `.xlsx`.

### 3. Lectura normalizada a filas
Un módulo `server/src/cargas/leerArchivo.js` devuelve `{ filas: [{ fila, sku, cantidad }] }`:
- `fila` es el número de fila en el archivo (el encabezado es la fila 1).
- `sku` es texto recortado y `cantidad` es el valor crudo (texto o número).

Valida encabezados (sin distinguir mayúsculas ni espacios), descarta filas vacías y aplica el límite de 5000 filas. No consulta la base.

### 4. Validación compartida entre vista previa y aplicación
`validarCarga(cliente, { tipo, filas })` en `server/src/cargas/validar.js`:
1. Valida cada fila sin la base: SKU vacío; cantidad que debe ser entera y mayor que 0 (se acepta `"10"` o `10`, se rechaza `"1.5"`, `"abc"` o vacío); agrupación por `lower(sku)` sumando las cantidades válidas de cada SKU. Las filas de un SKU repetido llevan un aviso (`avisos: [{ codigo: 'SKU_REPETIDO', mensaje, filas, total }]`), que no impide aplicar.
2. Busca de una vez los productos: `SELECT id, sku, nombre, stock FROM productos WHERE lower(sku) = ANY($1)`. En la aplicación agrega `ORDER BY id FOR UPDATE`, para bloquear las filas siempre en el mismo orden y evitar bloqueos mutuos con otras cargas.
3. Marca SKU inexistente y, si el tipo es salida, total del SKU mayor que el stock (con `disponible` y `total`). Si el total supera el stock, el error se pone en todas las filas del SKU. El stock resultante de cada fila es el del SKU tras sumar todas sus filas.
4. Devuelve `{ filas: [{ fila, sku, cantidad, producto?, stockActual?, stockResultante?, errores: [{ codigo, mensaje }], avisos: [...] }], resumen: { validas, conErrores, unidades, movimientos } }`, donde `movimientos` es la cantidad de SKUs distintos que se registrarían.

La vista previa la ejecuta sin transacción y responde 200 aunque haya errores: la vista previa es el resultado, no un fallo.

### 5. Aplicación en una transacción, un movimiento por SKU
Dentro de `conTransaccion`:
1. `validarCarga` con `FOR UPDATE`.
2. Si hay errores, rollback y 409 `CARGA_CON_ERRORES` con la vista previa recalculada en `detalles`, para que la interfaz muestre qué filas fallan ahora.
3. Si no hay errores, por cada SKU `UPDATE productos SET stock = stock ± total WHERE id = $1` y un único `INSERT ... SELECT * FROM unnest(...)` con un movimiento por SKU (cantidad = total sumado), todos con la misma `fecha`.
   - *Alternativa:* un movimiento por fila del archivo. Se descarta porque el usuario pidió sumar las cantidades. Un movimiento por SKU deja un historial más limpio y la cantidad coincide con el total que mostró la vista previa.
4. Commit y 201 con `{ registrados, movimientos: [...] }`.

Como las filas quedan bloqueadas desde el paso 1, ninguna salida simultánea puede cambiar el stock entre la validación y el UPDATE. El `CHECK (stock >= 0)` sigue como segunda barrera: si salta, el middleware lo convierte en 409 y la transacción se revierte entera.
- *Alternativa:* reutilizar el UPDATE condicional de un movimiento individual fila por fila. Funciona, pero al primer fallo no se tienen los errores de las demás filas. Se prefiere validar todo y luego escribir.

### 6. Fecha de la carga
Se reutiliza la validación de fecha de `server/src/routes/movimientos.js`, extraída a `server/src/validacion/fecha.js`: formato `YYYY-MM-DD`, fecha real, no posterior a `hoyNegocio()`, y por defecto hoy.

### 7. Plantilla
`GET /api/cargas/plantilla` responde `text/csv; charset=utf-8` con `Content-Disposition: attachment; filename="plantilla-carga.csv"` y el contenido `sku,cantidad\nCAM-001-M-BLA,10\n`. Se genera en el servidor para tener una sola fuente del formato.

### 8. Consultas del dashboard
Rutas en `server/src/routes/dashboard.js`:
- `GET /api/dashboard/categorias` → `[{ id, nombre, unidades }]` y `total`: `categorias LEFT JOIN productos`, `COALESCE(SUM(stock), 0)`, ordenado por `categorias.id`, para que salgan todas las categorías aunque no tengan productos.
- `GET /api/dashboard/rotacion?dias=30` → top 10: suma de `cantidad` de las salidas con `fecha >= hoy - (dias - 1)`, agrupada por producto, `ORDER BY unidades DESC, sku ASC LIMIT 10`.
- `GET /api/dashboard/estancados?dias=60` → productos con `stock > 0`, donde `referencia = COALESCE(MAX(fecha) de salidas, MIN(fecha) de cualquier movimiento)` y `hoy - referencia >= dias`, ordenados por días descendentes y luego por SKU. Se excluyen productos sin movimientos (stock 0, no aplican).
- "hoy" se pasa como parámetro desde `hoyNegocio()`, no con `CURRENT_DATE`, para respetar `TZ_NEGOCIO` y poder fijarlo en los tests.
- `dias` se valida como entero entre 1 y 365 (400 si no).
- Índice nuevo para las consultas por tipo y fecha: `CREATE INDEX movimientos_tipo_fecha_idx ON movimientos (tipo, fecha)`, en una migración nueva.

Son tres endpoints para que cambiar un período recalcule solo su bloque.

### 9. Interfaz
- **Rutas:** `/` Dashboard, `/productos` lista, `/productos/nuevo`, `/productos/:sku/editar`, `/movimientos` y `/cargas`. Se actualizan los enlaces internos que hoy apuntan a `/`: "Cancelar" y la navegación del formulario.
- **Dashboard:** tarjetas por categoría más una de total. El gráfico de barras es un componente SVG propio (`GraficoBarras.jsx`), accesible (el `svg` es un grupo con título y una descripción que resume los valores, y cada barra es enfocable con `role="img"` y su nombre y valor, para que el tooltip también aparezca con el teclado) y con el valor escrito sobre cada barra. Al construirlo se sigue la guía del skill `dataviz` (colores, ejes, accesibilidad). Debajo, las tablas de alta rotación y estancados, cada una con su campo "Días".
- **Períodos:** se guardan en la URL (`?rotacion=30&estancados=60`) con `useSearchParams`. Los campos validan 1–365 antes de pedir datos.
- **Carga masiva:**
  1. Elegir tipo (Carga o Descarga) y fecha, seleccionar archivo y pulsar "Vista previa".
  2. Se muestra el resumen y una tabla con las filas con error resaltadas y sus mensajes.
  3. "Aplicar carga" solo se habilita sin errores. Ante un 409 de aplicación, la tabla se reemplaza por la vista previa recalculada.
  4. Al terminar, se muestra la confirmación y se limpia el formulario.

  Botón "Descargar plantilla", que enlaza a `/api/cargas/plantilla`.
- `api.js` agrega `vistaPreviaCarga(formData)`: `fetch` sin `Content-Type`, para que el navegador ponga el `boundary`. Agrega también `aplicarCarga`, `dashboardCategorias`, `dashboardRotacion` y `dashboardEstancados`.

### 10. Seed
`npm run seed` (raíz) → `npm run seed -w server` → `node src/seed.js`.
- Usa `DATABASE_URL`, nunca `DATABASE_URL_TEST`. Se niega a ejecutarse si `NODE_ENV` es `test` o `production`.
- Si ya hay productos, se detiene con un mensaje. Con `npm run seed -- --reset` vacía antes `movimientos` y `productos` (no toca `categorias`).
- **Productos:** unas 30 variantes, 6 por categoría, siguiendo la convención de un SKU por variante (por ejemplo `CAM-001-M-BLA`).
- **Movimientos:** generador pseudoaleatorio con semilla fija (resultado reproducible). Recorre los 90 días hasta hoy en orden cronológico:
  - Para cada producto hay entradas periódicas y salidas que nunca superan el stock simulado.
  - Se fuerzan perfiles para que el dashboard muestre casos claros: alta rotación (muchas salidas recientes), estancados (stock positivo, última salida hace más de 60 días o ninguna), agotados (stock 0) y recién ingresados.
- **Escritura:** se insertan en una sola transacción los productos, los movimientos (`INSERT ... unnest`) y el stock final calculado. Se comprueba que `stock = Σentradas − Σsalidas` antes del commit.
- **Por qué no usar la API:** el seed escribe en SQL directo para fijar fechas pasadas en lote. La coherencia la garantiza la comprobación previa al commit y el `CHECK`.

### 11. Pruebas
- **Servidor:** tests de `leerArchivo` con CSV (coma, punto y coma, BOM, columnas extra, encabezados en mayúsculas) y con `.xlsx` generados en el test con `exceljs`; tests de `validarCarga` y de los endpoints, incluido un test de concurrencia (una carga de Descarga y una salida individual simultáneas sobre el mismo producto); tests de las tres consultas del dashboard con fechas relativas a `hoyNegocio()`.
- **Seed:** un test que ejecuta la función de seed contra `inventario_test` y verifica cantidades, la coherencia del stock y que el dashboard devuelve datos no vacíos.
- **Cliente:** tests de componente del Dashboard (tarjetas, gráfico, cambio de períodos en la URL) y de la pantalla de carga (vista previa con errores deshabilita Aplicar, aplicación correcta, 409 recalculado).

## Riesgos / Compromisos

- [Excel con formatos raros (celdas combinadas, fórmulas, fechas)] → Solo se usan los valores de las columnas `sku` y `cantidad`. Una cantidad no entera se marca como inválida en lugar de adivinar.
- [El archivo puede cambiar entre la vista previa y la aplicación] → La aplicación usa las filas devueltas por la vista previa, no el archivo, y las vuelve a validar.
- [Bloquear hasta 5000 productos en una carga] → La transacción es corta (un SELECT, N UPDATE y un INSERT). Bloquear en orden por id evita bloqueos mutuos.
- [El seed escribe sin pasar por la API] → Comprobación de coherencia antes del commit, `CHECK` de la base y un test que lo ejecuta.
- [Un producto creado y nunca movido no aparece en estancados] → Tiene stock 0, así que no es candidato a oferta. Coherente con la regla de stock mayor que 0.
- [Mover la lista de productos de `/` a `/productos` rompe enlaces guardados] → Es una aplicación local sin usuarios externos. Se acepta.

## Plan de migración

1. `npm install` (dependencias nuevas del servidor).
2. `npm run migrate` (índice `movimientos_tipo_fecha_idx`).
3. Opcional: `npm run seed` para cargar datos de ejemplo en `inventario`.

Para revertir: `npm run migrate down` quita el índice, y `npm run seed -- --reset` no tiene vuelta atrás (borra productos y movimientos de la base de desarrollo).
