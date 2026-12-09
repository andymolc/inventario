# Spec Delta

## MODIFIED Requirements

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
