# Delta de spec

## MODIFIED Requirements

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

## ADDED Requirements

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
