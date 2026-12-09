# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
