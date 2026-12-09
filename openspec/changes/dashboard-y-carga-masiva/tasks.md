# Tareas

## 1. Preparación

- [x] 1.1 Instalar `multer`, `csv-parse` y `exceljs` en `server`. Verificar que `npm install` termina y que `npm audit` no reporta vulnerabilidades altas ni críticas.
- [x] 1.2 Agregar la migración con el índice `movimientos_tipo_fecha_idx ON movimientos (tipo, fecha)`. Verificar que `npm run migrate up` y `npm run migrate down` funcionan, y que los tests existentes siguen pasando.
- [x] 1.3 Extraer la validación de fecha de `server/src/routes/movimientos.js` a `server/src/validacion/fecha.js` y usarla desde movimientos. Verificar que los tests de "Registro de movimiento" (fecha por defecto, fecha futura, fechas inválidas) siguen pasando sin cambios.

## 2. Lectura de archivos

- [x] 2.1 Implementar `server/src/cargas/leerArchivo.js` para CSV: delimitador `,` o `;`, BOM, encabezados sin distinguir mayúsculas ni espacios, columnas extra ignoradas, filas vacías descartadas y número de fila. Verificar con tests unitarios de cada caso.
- [x] 2.2 Agregar la lectura de `.xlsx` (primera hoja) con `exceljs`, con reconocimiento del formato por extensión y firma `PK`. Verificar con tests que generan un `.xlsx` en memoria con `exceljs` y lo leen.
- [x] 2.3 Agregar los rechazos de archivo: faltan columnas, formato no soportado, sin filas de datos, más de 5000 filas. Verificar con tests los mensajes de cada escenario de "Formato del archivo".

## 3. Validación y API de carga masiva

- [x] 3.1 Implementar `validarCarga` (errores por fila: SKU vacío o inexistente, cantidad inválida, stock insuficiente en Descarga contra el total del SKU; aviso `SKU_REPETIDO` con filas y total; stock resultante por SKU; resumen de válidas, con errores, unidades y movimientos). Verificar con tests de cada escenario de "Errores detectados en la vista previa" y "SKUs repetidos en el archivo".
- [x] 3.2 Implementar `POST /api/cargas/vista-previa` (multer en memoria, límite de 2 MB, `tipo`, `fecha` opcional) que responde 200 con filas y resumen sin modificar nada. Verificar con tests de "Vista previa con validación de cada fila", incluido que el stock y el historial no cambian, y que un archivo de más de 2 MB devuelve 400.
- [x] 3.3 Implementar `POST /api/cargas/aplicar` con revalidación `FOR UPDATE` ordenada por id, UPDATE de stock por SKU e `INSERT ... unnest` de un movimiento por SKU con la cantidad sumada, en una transacción, 201 con lo registrado o 409 `CARGA_CON_ERRORES` con la vista previa recalculada. Verificar con tests de "Aplicación de todo o nada", "Fecha de la carga" y "Aplicar un SKU repetido".
- [x] 3.4 Agregar un test de concurrencia: una carga de Descarga y una salida individual simultáneas sobre el mismo producto. Verificar que nunca queda stock negativo y que, si la carga falla, no registra ningún movimiento.
- [x] 3.5 Implementar `GET /api/cargas/plantilla`. Verificar con un test el `Content-Type`, el nombre `plantilla-carga.csv` y la primera línea `sku,cantidad`, y que la plantilla con un SKU existente pasa por la vista previa sin errores.

## 4. API del dashboard

- [x] 4.1 Implementar `GET /api/dashboard/categorias` (5 categorías siempre, unidades y total). Verificar con tests de "Unidades por categoría y total general", incluido el inventario vacío.
- [x] 4.2 Implementar `GET /api/dashboard/rotacion?dias=` (top 10 de salidas en el período que termina hoy en `TZ_NEGOCIO`, empates por SKU, `dias` entre 1 y 365). Verificar con tests de "Top de alta rotación" y del 400 por `dias` fuera de rango.
- [x] 4.3 Implementar `GET /api/dashboard/estancados?dias=` (stock mayor que 0; referencia: última salida o, si no hay, primer movimiento; orden por días). Verificar con tests de cada escenario de "Productos estancados".

## 5. Seed de datos de ejemplo

- [x] 5.1 Implementar `server/src/seed.js` con un generador de semilla fija: unos 30 productos (6 por categoría, un SKU por variante) y movimientos de los últimos 90 días con perfiles de alta rotación, estancados, agotados y recién ingresados, sin stock negativo en ningún momento, en una transacción con comprobación de coherencia antes del commit. Verificar con un test contra `inventario_test` que hay entre 25 y 35 productos en las 5 categorías, que el stock es igual a entradas menos salidas y que las tres consultas del dashboard devuelven datos.
- [x] 5.2 Agregar los scripts `seed` en `server` y en la raíz, la negativa a ejecutar con `NODE_ENV` `test` o `production` o con productos existentes, y la opción `--reset`. Verificar ejecutando `npm run seed` sobre `inventario` vacía, una segunda vez (se detiene con mensaje) y `npm run seed -- --reset`.

## 6. Interfaz: rutas y dashboard

- [x] 6.1 Mover la lista de productos a `/productos`, agregar las rutas `/` (Dashboard) y `/cargas`, actualizar la navegación (Dashboard, Productos, Movimientos, Carga masiva) y los enlaces que apuntaban a `/`. Verificar actualizando los tests existentes de `ProductoForm` y agregando un test de rutas que comprueba que `/` muestra el dashboard y `/productos` la lista.
- [x] 6.2 Agregar al cliente de API `dashboardCategorias`, `dashboardRotacion` y `dashboardEstancados`, y crear las tarjetas por categoría más el total y el componente `GraficoBarras` en SVG accesible, siguiendo el skill `dataviz`. Verificar con un test de componente que muestra los 5 valores, el total, una barra por categoría con su valor y el estado sin unidades.
- [x] 6.3 Agregar las tablas de alta rotación y estancados con su campo "Días" (1 a 365, guardado en la URL como `rotacion` y `estancados`). Verificar con tests de componente que cambiar a 7 días pide `dias=7` y actualiza la URL, que 0 o 400 muestran el error sin pedir datos y que al abrir con `?estancados=90` se usa 90.

## 7. Interfaz: carga masiva

- [x] 7.1 Agregar al cliente de API `vistaPreviaCarga(formData)` (sin `Content-Type` manual) y `aplicarCarga`. Verificar con tests unitarios que el `FormData` se envía tal cual y que un 409 conserva la vista previa recalculada en `detalles`.
- [x] 7.2 Crear la pantalla `/cargas`: tipo Carga o Descarga, fecha (hoy por defecto), archivo, botón "Vista previa", resumen (incluye los movimientos a registrar) y tabla con las filas con error resaltadas y los avisos de SKU repetido, y botón "Descargar plantilla". Verificar con un test de componente que una vista previa con errores muestra los mensajes por fila y deja deshabilitado "Aplicar carga", y que una vista previa solo con avisos de SKU repetido los muestra y permite aplicar.
- [x] 7.3 Implementar "Aplicar carga": confirmación con el número de movimientos registrados, limpieza del formulario y, ante un 409, reemplazo de la tabla por la vista previa recalculada. Verificar con tests de componente de ambos casos.

## 8. Integración y documentación

- [x] 8.1 Actualizar el `README.md` con la carga masiva (formato del archivo, límites, plantilla), el dashboard (definiciones de alta rotación y estancados) y `npm run seed` / `--reset`, y la tabla de la API con los endpoints nuevos. Verificar siguiendo el README para sembrar datos y abrir el dashboard.
- [x] 8.2 Prueba de punta a punta: `npm run seed -- --reset`, abrir el dashboard y comprobar tarjetas, gráfico, top y estancados; cambiar los días; descargar la plantilla, completarla con un error y ver que no se aplica; corregirla, aplicarla y comprobar que el dashboard refleja el nuevo stock. Verificar que `npm test` pasa completo y que `openspec validate dashboard-y-carga-masiva --strict` no reporta errores.
