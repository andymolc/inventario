# Tareas

## 1. Estructura del proyecto

- [x] 1.1 Crear el `package.json` raíz con workspaces `client` y `server` y los scripts `dev`, `test` y `migrate`. Verificar que `npm install` termina sin errores.
- [x] 1.2 Crear `server/` con Express, `pg`, `zod`, `node-pg-migrate`, `vitest` y `supertest`, y agregar `GET /api/salud`. Verificar que `npm run dev -w server` responde 200 en `/api/salud`.
- [x] 1.3 Crear `client/` con Vite + React + React Router, `vitest` y Testing Library, con proxy de `/api` al servidor. Verificar que `npm run dev -w client` carga la página y que un fetch a `/api/salud` llega al servidor.
- [x] 1.4 Agregar `.env.example` con `DATABASE_URL=postgres://usuario@localhost:5432/inventario`, `DATABASE_URL_TEST=postgres://usuario@localhost:5432/inventario_test`, `PORT` y `TZ_NEGOCIO=America/Bogota`, y un módulo de configuración que los lea. Verificar que el servidor arranca con los valores del ejemplo.

## 2. Base de datos

- [x] 2.1 Escribir la migración inicial con las tablas `categorias`, `productos` y `movimientos`, sus restricciones (`CHECK stock >= 0`, `CHECK cantidad > 0`, `CHECK tipo`, índice único sobre `lower(sku)`, `ON DELETE RESTRICT`) y las cinco categorías iniciales. Verificar que `npm run migrate up` y `npm run migrate down` funcionan sobre una base vacía.
- [x] 2.2 Crear el pool de conexión y el helper de transacciones, y una utilidad de tests que migra y limpia la base `inventario_test`, que ya existe (no la crea). Verificar con un test que conecta a `DATABASE_URL_TEST` y lee las 5 categorías.
- [x] 2.3 Agregar tests de restricciones de base: un SKU duplicado con otras mayúsculas falla y un `UPDATE` que deja stock negativo falla. Verificar que pasan.

## 3. API de categorías y productos

- [x] 3.1 Implementar el middleware de errores con formato `{ error: { codigo, mensaje, detalles? } }` y la traducción de los errores Postgres 23505/23514 a 409. Verificar con tests unitarios del middleware.
- [x] 3.2 Implementar `GET /api/categorias`. Verificar con un test que devuelve exactamente las cinco categorías.
- [x] 3.3 Implementar `POST /api/productos` con validación zod (campos obligatorios, recorte de espacios, categoría existente, `stock` solo si vale 0) y stock inicial 0. Verificar con tests de los escenarios de "Alta de producto" y "SKU único".
- [x] 3.4 Implementar `GET /api/productos` (filtro `categoriaId`) y `GET /api/productos/:sku` (búsqueda sin distinguir mayúsculas, 404 si no existe). Verificar con tests de los escenarios de "Consulta de productos".
- [x] 3.5 Implementar `PATCH /api/productos/:sku`: edita nombre y categoría, y responde 400 si llega `stock` o un `sku` distinto. Verificar con tests de los escenarios de "Edición de producto".
- [x] 3.6 Implementar `DELETE /api/productos/:sku` con 409 si el producto tiene movimientos. Verificar con tests de los escenarios de "Baja de producto".

## 4. API de movimientos

- [x] 4.1 Implementar `POST /api/movimientos` con validación (tipo, cantidad entera > 0, fecha `YYYY-MM-DD` no futura según `TZ_NEGOCIO`, fecha actual si falta) y la transacción con UPDATE condicional del diseño. Responder 404 si el SKU no existe y 409 con el stock disponible si no alcanza. Verificar con tests de los escenarios de "Registro de movimiento" y "Stock nunca negativo" (salida mayor e igual al stock).
- [x] 4.2 Agregar un test de concurrencia: con stock 5, dos salidas de 3 en paralelo. Verificar que una devuelve 201, la otra 409 y el stock final es 2.
- [x] 4.3 Implementar `GET /api/productos/:sku/movimientos`, ordenado por `fecha` y `creado_en` descendentes. Verificar con un test del escenario "Ver historial".
- [x] 4.4 Agregar un test de coherencia: después de varias entradas y salidas, el stock del producto es igual a la suma de entradas menos la de salidas, y no existen rutas PUT, PATCH ni DELETE para movimientos (devuelven 404). Verificar que pasa.

## 5. Interfaz: productos

- [x] 5.1 Crear el cliente de API (`fetch` y manejo del formato de error) y el layout con navegación entre Productos y Movimientos. Verificar con un test unitario del cliente de API que convierte un 409 en un error con su mensaje.
- [ ] 5.2 Crear la vista de lista de productos con SKU, nombre, categoría, stock, filtro por categoría y acción de eliminar con confirmación que muestra el error 409. Verificar con un test de componente y probándolo manualmente contra la API.
- [x] 5.3 Crear el formulario de alta y edición (SKU solo editable en el alta, sin campo de stock, selector de categoría) que muestra los errores de validación y de SKU duplicado. Verificar con un test de componente que el formulario de edición no permite cambiar el SKU ni el stock.

## 6. Interfaz: movimientos

- [x] 6.1 Crear la pantalla de movimientos: selector de producto por SKU que muestra nombre y stock actual, formulario de tipo, cantidad y fecha (hoy por defecto) y confirmación con el stock actualizado. Verificar con un test de componente del escenario "Registro desde la pantalla".
- [x] 6.2 Mostrar el rechazo por stock insuficiente con el stock disponible sin borrar lo ingresado, y una nota que explique que los errores se corrigen con un movimiento contrario. Verificar con un test de componente del escenario "Rechazo visible".
- [x] 6.3 Mostrar el historial del producto seleccionado debajo del formulario y refrescarlo tras cada registro. Verificar con un test de componente que el nuevo movimiento aparece primero.

## 7. Integración y documentación

- [x] 7.1 Escribir el `README.md` con requisitos (Node y PostgreSQL 16), la instalación local con `brew install postgresql@16`, `brew services start postgresql@16` y `createdb inventario` / `createdb inventario_test`, configuración de `.env` a partir de `.env.example`, la convención de un SKU por variante de talla o color, `npm run migrate`, `npm run dev` y `npm test`. Verificar siguiendo el README desde una base vacía hasta tener la app funcionando.
- [x] 7.2 Prueba de punta a punta manual: crear un producto, registrar una entrada de 10 y una salida de 4, intentar una salida de 7 (rechazada), intentar eliminar el producto (rechazado) y comprobar que el stock final es 6. Verificar que `npm test` pasa completo y que `openspec validate base-inventario --strict` no reporta errores.
