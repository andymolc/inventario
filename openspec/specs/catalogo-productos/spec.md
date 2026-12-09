# catalogo-productos Specification

## Purpose

Define las categorías del inventario de ropa y la gestión de productos (alta, consulta, edición y baja), identificados por un SKU único y con un stock actual visible pero no editable.

## Requirements

### Requirement: Categorías iniciales
El sistema SHALL ofrecer las categorías telas, camisas, pantalones, zapatos y sombreros desde su primera puesta en marcha, sin intervención del usuario. Las categorías no se crean, editan ni eliminan desde la aplicación en este cambio.

#### Scenario: Listar categorías
- **WHEN** el usuario consulta la lista de categorías
- **THEN** el sistema devuelve exactamente telas, camisas, pantalones, zapatos y sombreros

### Requirement: Alta de producto
El sistema SHALL permitir crear un producto indicando SKU, nombre y categoría. Los tres campos son obligatorios. El SKU y el nombre no pueden estar vacíos ni compuestos solo de espacios; se descartan los espacios al inicio y al final. El producto nuevo se crea con stock actual 0.

#### Scenario: Alta válida
- **WHEN** el usuario crea un producto con SKU "CAM-001", nombre "Camisa Oxford blanca" y categoría camisas
- **THEN** el sistema guarda el producto y lo devuelve con stock actual 0

#### Scenario: Falta un campo obligatorio
- **WHEN** el usuario crea un producto sin nombre
- **THEN** el sistema rechaza el alta con un error de validación que indica el campo faltante y no guarda nada

#### Scenario: Categoría inexistente
- **WHEN** el usuario crea un producto con una categoría que no existe
- **THEN** el sistema rechaza el alta con un error de validación

#### Scenario: Se intenta fijar stock en el alta
- **WHEN** el usuario envía un stock inicial distinto de 0 al crear un producto
- **THEN** el sistema rechaza el alta e indica que el stock solo cambia con movimientos

### Requirement: SKU único
El sistema MUST impedir que dos productos tengan el mismo SKU. La comparación no distingue mayúsculas de minúsculas.

#### Scenario: SKU repetido
- **GIVEN** existe un producto con SKU "CAM-001"
- **WHEN** el usuario crea otro producto con SKU "cam-001"
- **THEN** el sistema rechaza el alta con un error de conflicto que indica que el SKU ya existe

### Requirement: Consulta de productos
El sistema SHALL listar los productos mostrando SKU, nombre, categoría y stock actual, y permitir filtrarlos por categoría. También SHALL permitir obtener un producto por su SKU.

#### Scenario: Listado completo
- **WHEN** el usuario abre la lista de productos
- **THEN** el sistema muestra cada producto con su SKU, nombre, categoría y stock actual

#### Scenario: Filtro por categoría
- **WHEN** el usuario filtra la lista por la categoría zapatos
- **THEN** el sistema muestra solo los productos de esa categoría

#### Scenario: SKU no encontrado
- **WHEN** el usuario consulta un SKU que no existe
- **THEN** el sistema responde que el producto no existe

### Requirement: Edición de producto
El sistema SHALL permitir modificar el nombre y la categoría de un producto. El SKU no se puede modificar. El stock actual MUST NOT poder modificarse por edición.

#### Scenario: Edición válida
- **WHEN** el usuario cambia el nombre de un producto a "Camisa Oxford celeste"
- **THEN** el sistema guarda el nuevo nombre y el stock actual queda igual

#### Scenario: Se intenta editar el stock
- **WHEN** el usuario envía un valor de stock al editar un producto
- **THEN** el sistema rechaza la edición e indica que el stock solo cambia con movimientos

#### Scenario: Se intenta cambiar el SKU
- **WHEN** el usuario envía un SKU distinto al editar un producto
- **THEN** el sistema rechaza la edición e indica que el SKU no se puede modificar

### Requirement: Baja de producto
El sistema SHALL permitir eliminar un producto solo si no tiene movimientos registrados, para no perder el historial de stock.

#### Scenario: Baja sin movimientos
- **GIVEN** un producto sin movimientos
- **WHEN** el usuario lo elimina
- **THEN** el sistema lo elimina y deja de aparecer en la lista

#### Scenario: Baja con movimientos
- **GIVEN** un producto con al menos un movimiento
- **WHEN** el usuario intenta eliminarlo
- **THEN** el sistema rechaza la baja con un error de conflicto que indica que tiene movimientos registrados
