# reabastecimiento Specification

## Purpose

Permite fijar un stock mínimo opcional por producto y saber qué productos hay que reabastecer, ordenados por urgencia, antes de que se agoten.

## Requirements

### Requirement: Stock mínimo del producto
Cada producto SHALL poder tener un stock mínimo opcional: un número entero mayor o igual que 0, o ninguno. Un producto sin mínimo nunca está por reabastecer. El stock mínimo MUST NOT cambiar el stock actual, que solo cambia con movimientos.

#### Scenario: Producto sin mínimo
- **GIVEN** "CAM-001" no tiene stock mínimo y tiene stock 0
- **WHEN** se consultan los productos por reabastecer
- **THEN** "CAM-001" no aparece

#### Scenario: Fijar el mínimo no cambia el stock
- **GIVEN** "CAM-001" tiene stock 4 y no tiene mínimo
- **WHEN** un admin le fija un mínimo de 10
- **THEN** el stock de "CAM-001" sigue en 4 y no se registra ningún movimiento

#### Scenario: Mínimo inválido
- **WHEN** un admin envía un mínimo de -1, 2.5 o "diez"
- **THEN** el sistema lo rechaza con un error de validación y el mínimo del producto queda igual

### Requirement: Producto por reabastecer
Un producto SHALL estar por reabastecer cuando tiene stock mínimo y su stock actual es menor o igual que ese mínimo. Las unidades que faltan son el mínimo menos el stock actual.

#### Scenario: Stock por debajo del mínimo
- **GIVEN** "ZAP-001" tiene mínimo 10 y stock 3
- **WHEN** se consultan los productos por reabastecer
- **THEN** "ZAP-001" aparece con 7 unidades faltantes

#### Scenario: Stock igual al mínimo
- **GIVEN** "ZAP-002" tiene mínimo 5 y stock 5
- **WHEN** se consultan los productos por reabastecer
- **THEN** "ZAP-002" aparece con 0 unidades faltantes

#### Scenario: Stock por encima del mínimo
- **GIVEN** "ZAP-003" tiene mínimo 5 y stock 6
- **WHEN** se consultan los productos por reabastecer
- **THEN** "ZAP-003" no aparece

#### Scenario: Mínimo 0
- **GIVEN** "SOM-001" tiene mínimo 0
- **WHEN** su stock llega a 0 con una salida
- **THEN** "SOM-001" pasa a estar por reabastecer

### Requirement: Orden por urgencia
Los productos por reabastecer SHALL ordenarse por cobertura, de menor a mayor: stock actual dividido por el mínimo. Un stock 0 tiene cobertura 0. A igual cobertura, primero los que tienen más unidades faltantes; después, por SKU.

#### Scenario: Orden por cobertura
- **GIVEN** "A-1" tiene stock 0 y mínimo 5, "B-1" stock 2 y mínimo 10, y "C-1" stock 9 y mínimo 10
- **WHEN** se consultan los productos por reabastecer
- **THEN** aparecen en el orden "A-1", "B-1", "C-1"

#### Scenario: Empate de cobertura
- **GIVEN** "D-1" tiene stock 0 y mínimo 3, y "E-1" stock 0 y mínimo 20
- **WHEN** se consultan los productos por reabastecer
- **THEN** "E-1" aparece antes que "D-1"

### Requirement: Consulta de productos por reabastecer
La API SHALL devolver, a quien tenga permiso para ver el dashboard, la lista completa de productos por reabastecer en orden de urgencia, con SKU, nombre, categoría, stock actual, mínimo y unidades faltantes, y el total de productos de la lista.

#### Scenario: Consulta del operador
- **GIVEN** "luis" es operador y tiene sesión, y hay 3 productos por reabastecer
- **WHEN** consulta los productos por reabastecer
- **THEN** recibe los 3 con sus datos y un total de 3

#### Scenario: Sin sesión
- **WHEN** alguien consulta los productos por reabastecer sin sesión
- **THEN** recibe 401 `NO_AUTENTICADO`
