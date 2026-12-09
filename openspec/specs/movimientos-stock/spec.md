# movimientos-stock Specification

## Purpose

Registra cada cambio de stock como un movimiento de entrada (carga) o salida (descarga) por SKU, mantiene el stock actual de cada producto a partir de esos movimientos y garantiza que nunca quede negativo.

## Requirements

### Requirement: Registro de movimiento
El sistema SHALL permitir registrar un movimiento indicando SKU, tipo (entrada o salida), cantidad y fecha. La cantidad MUST ser un número entero mayor que 0. Si no se indica fecha, se usa la fecha actual. El movimiento registrado se devuelve con su identificador y el stock resultante del producto.

#### Scenario: Entrada válida
- **GIVEN** el producto "CAM-001" tiene stock 0
- **WHEN** el usuario registra una entrada de 10 unidades para "CAM-001" con fecha 2026-12-08
- **THEN** el sistema guarda el movimiento y el stock actual de "CAM-001" pasa a 10

#### Scenario: Salida válida
- **GIVEN** el producto "CAM-001" tiene stock 10
- **WHEN** el usuario registra una salida de 4 unidades para "CAM-001"
- **THEN** el sistema guarda el movimiento y el stock actual de "CAM-001" pasa a 6

#### Scenario: Fecha por defecto
- **WHEN** el usuario registra un movimiento sin fecha
- **THEN** el sistema guarda el movimiento con la fecha actual

#### Scenario: Cantidad inválida
- **WHEN** el usuario registra un movimiento con cantidad 0, negativa o con decimales
- **THEN** el sistema rechaza el movimiento con un error de validación y el stock no cambia

#### Scenario: Tipo inválido
- **WHEN** el usuario registra un movimiento con un tipo que no es entrada ni salida
- **THEN** el sistema rechaza el movimiento con un error de validación

#### Scenario: SKU inexistente
- **WHEN** el usuario registra un movimiento para un SKU que no existe
- **THEN** el sistema rechaza el movimiento indicando que el producto no existe

#### Scenario: Fecha futura
- **WHEN** el usuario registra un movimiento con una fecha posterior a la actual
- **THEN** el sistema rechaza el movimiento con un error de validación

### Requirement: Stock nunca negativo
El sistema MUST rechazar cualquier salida cuya cantidad supere el stock actual del producto. Un movimiento rechazado no se guarda y no modifica el stock. La regla se cumple también cuando llegan varias salidas a la vez para el mismo producto.

#### Scenario: Salida mayor que el stock
- **GIVEN** el producto "CAM-001" tiene stock 6
- **WHEN** el usuario registra una salida de 7 unidades
- **THEN** el sistema rechaza el movimiento indicando stock insuficiente y el stock disponible, y el stock sigue en 6

#### Scenario: Salida igual al stock
- **GIVEN** el producto "CAM-001" tiene stock 6
- **WHEN** el usuario registra una salida de 6 unidades
- **THEN** el sistema guarda el movimiento y el stock queda en 0

#### Scenario: Salidas simultáneas
- **GIVEN** el producto "CAM-001" tiene stock 5
- **WHEN** llegan al mismo tiempo dos salidas de 3 unidades cada una
- **THEN** el sistema acepta solo una, rechaza la otra por stock insuficiente y el stock queda en 2

### Requirement: Stock solo cambia por movimientos
El stock actual de un producto MUST ser siempre igual a la suma de sus entradas menos la suma de sus salidas. No existe otra forma de cambiar el stock.

#### Scenario: Stock coherente con el historial
- **GIVEN** un producto con entradas de 10 y 5 unidades y una salida de 4
- **WHEN** el usuario consulta el producto
- **THEN** su stock actual es 11

### Requirement: Movimientos inmutables
Los movimientos registrados MUST NOT poder editarse ni eliminarse. Un error se corrige registrando un movimiento del tipo contrario.

#### Scenario: Corrección de un error
- **GIVEN** se registró por error una entrada de 10 unidades en lugar de 1
- **WHEN** el usuario registra una salida de 9 unidades
- **THEN** el stock queda corregido y ambos movimientos permanecen en el historial

### Requirement: Historial de movimientos por producto
El sistema SHALL mostrar los movimientos de un producto, del más reciente al más antiguo, con tipo, cantidad, fecha y usuario que lo registró. En la API, el campo `usuario` SHALL ser el nombre del autor, o `null` si el movimiento no tiene autor. En la pantalla, un movimiento sin autor SHALL mostrar "—".

#### Scenario: Ver historial
- **GIVEN** el producto "CAM-001" tiene tres movimientos
- **WHEN** el usuario consulta sus movimientos
- **THEN** el sistema muestra los tres, del más reciente al más antiguo, con tipo, cantidad, fecha y usuario

#### Scenario: Movimiento sin autor
- **GIVEN** "CAM-001" tiene un movimiento registrado antes de existir las cuentas
- **WHEN** el usuario consulta su historial en la pantalla de movimientos
- **THEN** ese movimiento muestra "—" en la columna Usuario

### Requirement: Pantalla de registro de movimientos
La interfaz SHALL ofrecer una pantalla para registrar movimientos donde el usuario elige el producto por SKU, ve su nombre y stock actual, indica tipo, cantidad y fecha, y recibe confirmación o el motivo del rechazo.

#### Scenario: Registro desde la pantalla
- **WHEN** el usuario elige "CAM-001", tipo salida, cantidad 2 y confirma
- **THEN** la pantalla muestra el movimiento registrado y el stock actualizado

#### Scenario: Rechazo visible
- **WHEN** el usuario intenta una salida mayor que el stock disponible
- **THEN** la pantalla muestra el mensaje de stock insuficiente con el stock disponible y no borra los datos ingresados

### Requirement: Autor del movimiento
Cada movimiento SHALL guardar el usuario que lo registró: el que tiene la sesión al registrar un movimiento individual o al aplicar una carga masiva. El autor SHALL no poder indicarse en el cuerpo de la petición. Los movimientos registrados antes de existir las cuentas, y los de los datos de ejemplo, SHALL quedar sin autor.

#### Scenario: Movimiento con autor
- **GIVEN** "luis" tiene sesión
- **WHEN** registra una entrada de 5 unidades de "CAM-001"
- **THEN** el movimiento queda guardado con "luis" como autor y la respuesta incluye `usuario: "luis"`

#### Scenario: Autor no falsificable
- **GIVEN** "luis" tiene sesión
- **WHEN** registra un movimiento enviando además `usuario: "ana"` en el cuerpo
- **THEN** el movimiento queda con "luis" como autor

#### Scenario: Carga masiva con autor
- **GIVEN** "ana" es admin y tiene sesión
- **WHEN** aplica una carga masiva de 3 filas
- **THEN** los 3 movimientos quedan con "ana" como autor
