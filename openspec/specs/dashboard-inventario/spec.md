# dashboard-inventario Specification

## Purpose

Da una vista general del inventario como página de inicio: unidades por categoría y en total, los productos que más se venden y los que están estancados y conviene ofertar.

## Requirements

### Requirement: Dashboard como página de inicio
La interfaz SHALL mostrar el dashboard al abrir la aplicación en la ruta `/`. La lista de productos SHALL quedar en `/productos`. La navegación SHALL incluir, de Dashboard, Productos, Movimientos y Carga masiva, las secciones que el rol del usuario permite: el admin ve las cuatro y el operador no ve Carga masiva.

#### Scenario: Abrir la aplicación
- **WHEN** el usuario abre la aplicación en `/`
- **THEN** ve el dashboard

#### Scenario: Ir a productos
- **WHEN** el usuario elige Productos en la navegación
- **THEN** ve la lista de productos en `/productos`

#### Scenario: Navegación según el rol
- **WHEN** un operador abre la aplicación
- **THEN** la navegación incluye Dashboard, Productos y Movimientos, y no Carga masiva

### Requirement: Unidades por categoría y total general
El dashboard SHALL mostrar, para cada una de las categorías telas, camisas, pantalones, zapatos y sombreros, la suma del stock actual de sus productos, en una tarjeta por categoría y en un gráfico de barras, además del total general de unidades. Una categoría sin productos muestra 0.

#### Scenario: Totales por categoría
- **GIVEN** camisas tiene productos con stock 10 y 5, zapatos un producto con stock 3, y las demás categorías no tienen stock
- **WHEN** el usuario abre el dashboard
- **THEN** las tarjetas muestran camisas 15, zapatos 3, telas 0, pantalones 0 y sombreros 0, y el total general es 18

#### Scenario: Gráfico de barras
- **WHEN** el usuario abre el dashboard
- **THEN** ve un gráfico de barras con una barra por categoría, en el mismo orden que las tarjetas, con su valor visible

#### Scenario: Inventario vacío
- **WHEN** no hay productos con stock
- **THEN** todas las categorías y el total general muestran 0 y el gráfico indica que no hay unidades

### Requirement: Top de alta rotación
El dashboard SHALL mostrar hasta 10 productos ordenados por unidades de salida en los últimos N días, contando hoy (N = 30 por defecto), con SKU, nombre, categoría, unidades de salida y stock actual. Solo aparecen productos con al menos una salida en el período. Los empates se ordenan por SKU.

#### Scenario: Ranking de alta rotación
- **GIVEN** en los últimos 30 días "CAM-001" tuvo salidas por 40 unidades, "ZAP-001" por 25 y "SOM-001" ninguna
- **WHEN** el usuario abre el dashboard
- **THEN** el top muestra primero "CAM-001" con 40 y luego "ZAP-001" con 25, y no incluye "SOM-001"

#### Scenario: Salidas fuera del período
- **GIVEN** "PAN-001" solo tuvo salidas hace 45 días
- **WHEN** el período de rotación es de 30 días
- **THEN** "PAN-001" no aparece en el top

#### Scenario: Más de 10 productos con salidas
- **WHEN** 14 productos tuvieron salidas en el período
- **THEN** el top muestra solo los 10 con más unidades de salida

### Requirement: Productos estancados
El dashboard SHALL listar como candidatos a oferta los productos con stock mayor que 0 sin salidas en los últimos M días (M = 60 por defecto). Para cada uno muestra SKU, nombre, categoría, stock, fecha de la última salida (o "sin salidas") y días transcurridos. Si nunca tuvo salidas, los días se cuentan desde su primer movimiento. Se ordenan de más a menos días.

#### Scenario: Producto sin salidas recientes
- **GIVEN** "SOM-002" tiene stock 8 y su última salida fue hace 75 días
- **WHEN** el período de estancamiento es de 60 días
- **THEN** "SOM-002" aparece en la lista con 75 días sin salidas

#### Scenario: Producto que nunca tuvo salidas
- **GIVEN** "TEL-003" tiene stock 20, nunca tuvo salidas y su primera entrada fue hace 70 días
- **WHEN** el período de estancamiento es de 60 días
- **THEN** "TEL-003" aparece con "sin salidas" y 70 días

#### Scenario: Producto recién ingresado
- **GIVEN** "TEL-004" tiene stock 10, nunca tuvo salidas y su primera entrada fue hace 5 días
- **WHEN** el período de estancamiento es de 60 días
- **THEN** "TEL-004" no aparece en la lista

#### Scenario: Producto sin stock
- **GIVEN** "PAN-002" tiene stock 0 y no tuvo salidas en 90 días
- **WHEN** el usuario abre el dashboard
- **THEN** "PAN-002" no aparece en la lista

### Requirement: Períodos configurables desde la pantalla
El dashboard SHALL permitir cambiar desde la pantalla los días del período de alta rotación y del de estancamiento, con enteros entre 1 y 365. Al cambiarlos, el ranking y la lista se recalculan. Los valores elegidos quedan en la dirección de la página, de modo que recargarla los conserva.

#### Scenario: Cambiar el período de rotación
- **WHEN** el usuario cambia el período de alta rotación a 7 días
- **THEN** el top se recalcula con las salidas de los últimos 7 días y la dirección de la página refleja el valor 7

#### Scenario: Valor fuera de rango
- **WHEN** el usuario ingresa 0 o 400 días
- **THEN** el sistema no recalcula e indica que el valor debe estar entre 1 y 365

#### Scenario: Recargar la página
- **GIVEN** el usuario fijó 90 días para estancamiento
- **WHEN** recarga la página
- **THEN** el dashboard sigue usando 90 días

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
