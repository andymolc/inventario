# Propuesta

## Por qué

El negocio de ropa no tiene un sistema para saber cuánto stock hay de cada producto ni por qué cambió. Este cambio crea la base del inventario: un catálogo de productos por categoría y un registro de movimientos de entrada y salida que mantiene el stock correcto y lo explica.

## Qué cambia

- Nuevo proyecto con frontend React (Vite), API Node (Express) y base de datos PostgreSQL.
- Categorías iniciales fijas, cargadas al crear la base: telas, camisas, pantalones, zapatos, sombreros.
- CRUD básico de productos: SKU único, nombre, categoría y stock actual (solo lectura).
- El stock de un producto nuevo empieza en 0. Solo cambia con movimientos; ni el alta ni la edición de un producto pueden fijarlo.
- Registro de movimientos por SKU: tipo (entrada o salida), cantidad entera positiva y fecha.
- Se rechaza cualquier salida que dejaría el stock en negativo.
- Pantalla para registrar movimientos y ver los movimientos de un producto.
- **Fuera de alcance**: dashboard, carga masiva de archivos, reportes, autenticación y usuarios, ABM de categorías.

## Capacidades

### Capacidades nuevas
- `catalogo-productos`: categorías del inventario y CRUD de productos (SKU único, nombre, categoría, stock actual de solo lectura).
- `movimientos-stock`: registro de entradas y salidas por SKU con fecha y cantidad, actualización del stock y regla de stock nunca negativo.

### Capacidades modificadas
- Ninguna (no hay specs existentes).

## Impacto

- Código nuevo: `client/` (React + Vite), `server/` (Express) y migraciones SQL con datos iniciales de categorías.
- API REST nueva: `/api/categorias`, `/api/productos`, `/api/movimientos`.
- Dependencias nuevas: React, Vite, Express, `pg` y una herramienta de migraciones. Se necesita una instancia de PostgreSQL.
