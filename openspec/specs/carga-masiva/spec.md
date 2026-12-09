# carga-masiva Specification

## Purpose

Permite registrar de una vez muchos movimientos del mismo tipo (carga o descarga) desde un archivo CSV o Excel, con una vista previa que muestra todos los errores antes de aplicar y una aplicación de todo o nada.

## Requirements

### Requirement: Formato del archivo
El sistema SHALL aceptar archivos CSV (separados por coma o punto y coma, en UTF-8) y Excel `.xlsx` (primera hoja) con una fila de encabezado que incluya las columnas `sku` y `cantidad`, y opcionalmente `stock_minimo`. Los encabezados no distinguen mayúsculas ni espacios, las columnas extra se ignoran y las filas totalmente vacías se descartan. El archivo admite hasta 2 MB y 5000 filas de datos.

#### Scenario: CSV válido
- **WHEN** el usuario sube un CSV con encabezado `SKU;Cantidad` y dos filas de datos
- **THEN** el sistema lee las dos filas con sus valores de `sku` y `cantidad`

#### Scenario: Excel válido
- **WHEN** el usuario sube un `.xlsx` cuya primera hoja tiene las columnas `sku` y `cantidad`
- **THEN** el sistema lee las filas de esa hoja

#### Scenario: Faltan columnas
- **WHEN** el usuario sube un archivo sin la columna `cantidad`
- **THEN** el sistema rechaza el archivo indicando que faltan las columnas `sku` y `cantidad`, sin mostrar vista previa

#### Scenario: Formato no soportado
- **WHEN** el usuario sube un archivo que no es CSV ni `.xlsx`
- **THEN** el sistema rechaza el archivo indicando los formatos aceptados

#### Scenario: Archivo sin filas o demasiado grande
- **WHEN** el usuario sube un archivo sin filas de datos, de más de 2 MB o con más de 5000 filas
- **THEN** el sistema rechaza el archivo indicando el motivo

#### Scenario: Columna de stock mínimo
- **WHEN** el usuario sube un CSV con encabezado `sku,cantidad,Stock Minimo` y una fila "CAM-001,10,4"
- **THEN** el sistema lee la fila con cantidad 10 y stock mínimo 4

### Requirement: Vista previa con validación de cada fila
Antes de aplicar, el sistema SHALL mostrar todas las filas leídas con su número de fila en el archivo, el SKU, la cantidad y, para las válidas, el nombre del producto y el stock actual y resultante. Cada fila con problemas muestra todos sus errores. La vista previa no modifica nada.

#### Scenario: Todas las filas válidas
- **GIVEN** existen "CAM-001" con stock 5 y "ZAP-001" con stock 0
- **WHEN** el usuario elige Carga y sube un archivo con "CAM-001;10" y "ZAP-001;3"
- **THEN** la vista previa muestra 2 filas válidas, 0 errores, y el stock resultante es 15 y 3

#### Scenario: La vista previa no cambia el stock
- **WHEN** el usuario genera una vista previa válida y no la aplica
- **THEN** el stock de los productos y su historial siguen igual

### Requirement: Errores detectados en la vista previa
El sistema MUST marcar como error: el SKU vacío o inexistente; la cantidad vacía, no entera o menor o igual que 0; y, en una Descarga, la cantidad total del SKU en el archivo mayor que el stock actual del producto.

#### Scenario: SKU inexistente
- **WHEN** el archivo tiene una fila con SKU "NO-EXISTE"
- **THEN** esa fila se marca con el error "SKU inexistente"

#### Scenario: Cantidad inválida
- **WHEN** el archivo tiene filas con cantidad "0", "-2", "1.5" o "abc"
- **THEN** cada una se marca con el error de cantidad inválida

#### Scenario: Descarga que dejaría stock negativo
- **GIVEN** "CAM-001" tiene stock 4
- **WHEN** el usuario elige Descarga y el archivo tiene "CAM-001;6"
- **THEN** la fila se marca con el error de stock insuficiente, indicando el stock disponible 4

#### Scenario: Resumen de la vista previa
- **WHEN** la vista previa tiene filas válidas y con errores
- **THEN** el sistema muestra cuántas filas son válidas, cuántas tienen errores, el total de unidades de las filas válidas y cuántos movimientos se registrarían

### Requirement: SKUs repetidos en el archivo
Si un SKU aparece en varias filas, sin distinguir mayúsculas, el sistema SHALL sumar sus cantidades y tratarlo como un solo movimiento. No es un error: la vista previa muestra en esas filas un aviso con las filas involucradas y el total sumado. En una Descarga, el stock se valida contra ese total, y el stock resultante mostrado es el que queda tras sumar todas las filas del SKU.

#### Scenario: Aviso de SKU repetido
- **GIVEN** "CAM-001" tiene stock 5
- **WHEN** el usuario elige Carga y el archivo tiene "CAM-001;3" en la fila 2 y "cam-001;4" en la fila 5
- **THEN** ambas filas son válidas, muestran el aviso de SKU repetido en las filas 2 y 5 con total 7, el stock resultante es 12 y el resumen indica 1 movimiento

#### Scenario: Descarga repetida que supera el stock
- **GIVEN** "CAM-001" tiene stock 5
- **WHEN** el usuario elige Descarga y el archivo tiene "CAM-001;3" y "CAM-001;3"
- **THEN** ambas filas se marcan con el error de stock insuficiente, indicando el total 6 y el stock disponible 5

#### Scenario: Descarga repetida dentro del stock
- **GIVEN** "CAM-001" tiene stock 5
- **WHEN** el usuario elige Descarga y el archivo tiene "CAM-001;2" y "CAM-001;3"
- **THEN** ambas filas son válidas con el aviso de SKU repetido y el stock resultante es 0

#### Scenario: Aplicar un SKU repetido
- **GIVEN** una vista previa válida de Carga con "CAM-001;3" y "CAM-001;4"
- **WHEN** el usuario confirma la aplicación
- **THEN** el sistema registra un único movimiento de entrada de 7 unidades para "CAM-001"

### Requirement: Aplicación de todo o nada
El sistema SHALL aplicar la carga solo si ninguna fila tiene errores. Al aplicar, MUST volver a validar todas las filas contra el stock vigente y registrar en una sola transacción un movimiento por SKU, todos con el tipo elegido y la misma fecha. Si alguna fila falla, no se registra ningún movimiento.

#### Scenario: Aplicar una carga válida
- **GIVEN** una vista previa de Carga con 3 filas válidas de 3 SKUs distintos
- **WHEN** el usuario confirma la aplicación
- **THEN** el sistema registra 3 movimientos de entrada, actualiza el stock de los 3 productos y muestra cuántos movimientos registró

#### Scenario: Hay errores en la vista previa
- **WHEN** la vista previa tiene al menos una fila con error
- **THEN** la opción de aplicar no está disponible y el sistema indica que se deben corregir los errores en el archivo y volver a subirlo

#### Scenario: El stock cambió entre la vista previa y la aplicación
- **GIVEN** una vista previa de Descarga válida con "CAM-001;4" cuando el stock era 4
- **AND** otra persona registra una salida de 2 de "CAM-001" antes de que se aplique
- **WHEN** el usuario confirma la aplicación
- **THEN** el sistema rechaza toda la carga, no registra ningún movimiento y muestra la fila que ahora falla con el stock disponible 2

### Requirement: Fecha de la carga
El sistema SHALL permitir indicar una única fecha para todos los movimientos de la carga, con las mismas reglas que un movimiento individual: por defecto la fecha actual del negocio y nunca posterior a ella.

#### Scenario: Fecha por defecto
- **WHEN** el usuario aplica una carga sin cambiar la fecha
- **THEN** todos los movimientos registrados tienen la fecha actual

#### Scenario: Fecha futura
- **WHEN** el usuario indica una fecha posterior a hoy
- **THEN** el sistema rechaza la carga con un error de validación

### Requirement: Plantilla descargable
El sistema SHALL ofrecer la descarga de una plantilla CSV con el encabezado `sku,cantidad` y una fila de ejemplo.

#### Scenario: Descargar plantilla
- **WHEN** el usuario pulsa "Descargar plantilla"
- **THEN** se descarga un archivo `plantilla-carga.csv` cuya primera línea es `sku,cantidad`

#### Scenario: La plantilla se puede volver a subir
- **WHEN** el usuario reemplaza la fila de ejemplo por SKUs existentes y sube la plantilla
- **THEN** el sistema la acepta y muestra la vista previa

### Requirement: Stock mínimo en la carga masiva
Si una fila trae un valor en `stock_minimo`, el sistema SHALL validarlo como entero mayor o igual que 0 y, al aplicar la carga, fijarlo como mínimo del producto en la misma transacción que los movimientos, en Carga y en Descarga. Una celda vacía no cambia el mínimo. Un SKU repetido con mínimos distintos es un error en esas filas.

#### Scenario: Fijar el mínimo con una carga
- **GIVEN** "CAM-001" tiene stock 5 y no tiene mínimo
- **WHEN** el usuario aplica una Carga con "CAM-001,10,8"
- **THEN** el stock de "CAM-001" pasa a 15 y su mínimo a 8

#### Scenario: Celda vacía
- **GIVEN** "CAM-001" tiene mínimo 8
- **WHEN** el usuario aplica una Carga con "CAM-001,3," (sin mínimo)
- **THEN** el mínimo de "CAM-001" sigue en 8

#### Scenario: Mínimo inválido
- **WHEN** el archivo tiene filas con `stock_minimo` "-1", "2.5" o "abc"
- **THEN** cada una se marca con el error de stock mínimo inválido y no se puede aplicar la carga

#### Scenario: SKU repetido con mínimos distintos
- **WHEN** el archivo tiene "CAM-001,3,5" y "CAM-001,2,7"
- **THEN** ambas filas se marcan con el error de mínimos distintos para el mismo SKU

#### Scenario: Vista previa del mínimo
- **GIVEN** "CAM-001" tiene mínimo 5
- **WHEN** el usuario genera la vista previa de un archivo con "CAM-001,10,8"
- **THEN** la fila muestra el mínimo actual 5 y el nuevo 8, y el mínimo del producto no cambia hasta aplicar

#### Scenario: Carga con errores no cambia mínimos
- **GIVEN** un archivo con "CAM-001,10,8" y una fila con SKU inexistente
- **WHEN** el usuario intenta aplicar la carga
- **THEN** no se registra ningún movimiento y el mínimo de "CAM-001" no cambia
