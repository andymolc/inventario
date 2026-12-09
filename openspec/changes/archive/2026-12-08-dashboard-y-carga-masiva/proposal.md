# Propuesta

## Por qué

Hoy cada movimiento se registra a mano, uno por uno. Eso es lento cuando llega un pedido grande o se despacha mucha mercadería. Además, no hay una vista general del inventario: para saber cuántas unidades hay por categoría, qué se vende más o qué está quieto, hay que revisar producto por producto. Este cambio agrega la carga masiva de movimientos desde un archivo y un dashboard como página de inicio.

## Qué cambia

- **Carga masiva:** el usuario elige Carga (entrada) o Descarga (salida) y sube un archivo CSV o Excel (`.xlsx`) con columnas `sku` y `cantidad`.
  - Antes de aplicar, una vista previa muestra las filas válidas y los errores: SKU inexistente, cantidad inválida y salidas que dejarían el stock negativo.
  - Si un SKU aparece varias veces en el archivo, sus cantidades se suman en un solo movimiento. La vista previa lo avisa, y en una Descarga el stock se valida contra el total sumado.
  - Archivos de hasta 2 MB y 5000 filas.
  - Si hay al menos un error, no se aplica nada. Si todo es válido, se registran todos los movimientos en una sola transacción: o entran todos o ninguno.
  - Todos los movimientos del archivo llevan la misma fecha, que por defecto es hoy.
  - Botón para descargar una plantilla CSV.
- **Dashboard como página de inicio** (la lista de productos pasa a `/productos`):
  - Total de unidades por categoría en tarjetas y en un gráfico de barras, más el total general.
  - Top 10 de productos de alta rotación: más unidades de salida en los últimos N días (30 por defecto).
  - Productos estancados, candidatos a oferta: stock mayor que 0 y sin salidas en los últimos M días o más (60 por defecto).
  - N y M se pueden cambiar desde la pantalla.
- **Datos de ejemplo:** un script `npm run seed` carga en la base de desarrollo unos 30 productos repartidos en las 5 categorías y movimientos de los últimos 90 días. Los movimientos se generan siguiendo las mismas reglas de stock.
- La regla de que el stock solo cambia por movimientos y nunca queda negativo se mantiene para la carga masiva y para los datos de ejemplo.
- **Fuera de alcance:** reportes exportables, edición de filas dentro de la vista previa, cargas con tipos mezclados (entradas y salidas en un mismo archivo), formato `.xls` antiguo y guardar en el servidor la configuración de días.

## Capacidades

### Capacidades nuevas
- `carga-masiva`: registro de muchos movimientos de un mismo tipo desde un archivo CSV o Excel, con vista previa, validación completa, aplicación de todo o nada y plantilla descargable.
- `dashboard-inventario`: página de inicio con unidades por categoría y total general, ranking de alta rotación y lista de productos estancados, con períodos configurables.

### Capacidades modificadas
- Ninguna. Las reglas de `movimientos-stock` (stock no negativo, movimientos inmutables, stock igual a entradas menos salidas) se aplican sin cambios a los movimientos creados por la carga masiva.

## Impacto

- API nueva: `/api/cargas/plantilla`, `/api/cargas/vista-previa`, `/api/cargas/aplicar` y `/api/dashboard/*`.
- Dependencias nuevas en el servidor: lectura de CSV y de `.xlsx`, y recepción de archivos subidos.
- Interfaz: nueva página de inicio (Dashboard), nueva pantalla de carga masiva, y la lista de productos se mueve de `/` a `/productos`.
- Script nuevo `npm run seed`, que solo escribe en la base de desarrollo.
- Sin cambios en el esquema de tablas existente. Puede hacer falta un índice para las consultas del dashboard.
