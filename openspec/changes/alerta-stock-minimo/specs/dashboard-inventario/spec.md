# Delta de spec

## ADDED Requirements

### Requirement: Productos por reabastecer en el dashboard
El dashboard SHALL mostrar una tarjeta "Por reabastecer" con la cantidad de productos por reabastecer y su lista en orden de urgencia, con SKU, nombre, categoría, stock, mínimo y unidades faltantes. Cada SKU enlaza a sus movimientos. Si no hay ninguno, la tarjeta lo indica.

#### Scenario: Tarjeta con productos
- **GIVEN** "A-1" tiene stock 0 y mínimo 5, y "B-1" stock 2 y mínimo 10
- **WHEN** el usuario abre el dashboard
- **THEN** la tarjeta "Por reabastecer" muestra 2 productos: primero "A-1" con 5 faltantes y luego "B-1" con 8 faltantes

#### Scenario: Nada por reabastecer
- **WHEN** ningún producto está en o por debajo de su mínimo
- **THEN** la tarjeta muestra 0 e indica que no hay productos por reabastecer

#### Scenario: Se actualiza con los movimientos
- **GIVEN** "B-1" tiene stock 2 y mínimo 10
- **WHEN** se registra una entrada de 9 unidades de "B-1" y el usuario vuelve a abrir el dashboard
- **THEN** "B-1" ya no aparece en la tarjeta
