# Tareas

## 1. Línea base

- [x] 1.1 Escribir en el scratchpad un guion que, sobre `inventario` sembrada con `npm run seed -- --reset`, guarde estado, `Content-Type`, `Content-Disposition` y cuerpo de: todas las rutas GET (categorías, productos con y sin filtro, un producto, historial, plantilla, dashboard con días por defecto y con 7/90), los errores 400, 404 y 409 de productos y movimientos (alta inválida, SKU duplicado, edición de stock y de SKU, baja con movimientos, salida mayor que el stock, SKU inexistente, fecha futura), y la vista previa y la aplicación de una carga con error y con SKU repetido. Verificar ejecutándolo dos veces seguidas y comprobando que las dos salidas son idénticas.
- [x] 1.2 Registrar la línea base: `npm test` (133 tests del servidor y 39 del cliente) y `npm audit`. Verificar que todo pasa y anotar los totales para compararlos al final.

## 2. Dominio

- [x] 2.1 Crear `server/src/domain/errores.js` (`ErrorDominio`, `ErrorValidacion`, `NoEncontrado`, `Conflicto` y helpers), `movimiento.js` (`TIPOS`, `MAX_ENTERO`, `cantidadValida`, `delta`) y `fecha.js` (`esFechaReal`, `esFutura`). Verificar con tests unitarios en `server/test/dominio/` sin base de datos.
- [x] 2.2 Crear `server/src/domain/producto.js` (`normalizarSku`, `normalizarNombre`, `mismoSku`, clase `Producto` con `aplicarMovimiento` que lanza `STOCK_INSUFICIENTE` con el mensaje actual y `disponible`). Verificar con tests unitarios de entrada, salida, salida igual al stock, salida mayor que el stock y desborde de `MAX_ENTERO`.
- [x] 2.3 Mover la lógica de `cargas/validar.js` a `server/src/domain/carga.js` como `validarFilasCarga({ tipo, filas, productosPorSku })`, sin consultas. Verificar con tests unitarios que reproducen sin base de datos los escenarios de errores, SKUs repetidos y resumen.
- [x] 2.4 Agregar `server/test/arquitectura.test.js` con las reglas de dependencia del diseño (decisión 2). Verificar que pasa con `domain/` ya creado y que falla si se agrega a propósito un `import 'pg'` en un archivo de `domain/` (probarlo y revertirlo).

## 3. Infraestructura

- [x] 3.1 Mover `config.js`, `db.js` y `migraciones.js` a `infrastructure/` (`config.js`, `db/pool.js`, `db/migraciones.js`) y extraer `hoyNegocio` a `infrastructure/reloj.js`. Actualizar los imports de `migrate.js`, `seed.js`, `index.js`, el código que aún no se movió y los tests (`setup.js`, `global-setup.js` y los que importan `db.js` o `config.js`), solo en las rutas. Verificar que `npm test -w server` pasa completo y que `npm run migrate` funciona.
- [x] 3.2 Mover `cargas/leerArchivo.js` a `infrastructure/archivos/leerArchivo.js`, de modo que sus rechazos lancen `ErrorValidacion` con los mismos códigos y mensajes, y `seed/sembrar.js` a `infrastructure/seed/sembrar.js`. Actualizar las rutas de import de `leerArchivo.test.js` y `seed.test.js`, y en `leerArchivo.test.js` cambiar `status: 400` por `name: 'ErrorValidacion'` (excepción aprobada, design.md decisión 10). Verificar que esos tests y `npm run seed` (segunda ejecución: mensaje de base con datos) se comportan igual.
- [x] 3.3 Crear los repositorios PostgreSQL (`categorias`, `productos` con `bloquearPorSku`, `bloquearPorSkus`, `buscarPorSkus`, `guardarStock` y `guardarStocks`, `movimientos` con `insertar`, `insertarVarios`, `historial` y `existeParaProducto`, y `dashboard` con el SQL actual) y `db/unidadDeTrabajo.js`. Verificar con tests de integración contra `inventario_test` que el commit y el rollback de la unidad de trabajo funcionan y que `bloquearPorSku` devuelve un `Producto`.

## 4. Casos de uso

- [x] 4.1 Crear `application/puertos.js` (contratos JSDoc) y `application/catalogo.js` (categorías y productos) con las reglas y textos actuales de `routes/productos.js`. Verificar con tests unitarios que usan repositorios falsos en memoria (categoría inexistente, SKU duplicado, stock no editable, SKU no editable, baja con movimientos).
- [x] 4.2 Crear `application/movimientos.js` (`registrarMovimiento` con unidad de trabajo, `bloquearPorSku` y `Producto.aplicarMovimiento`; `historial`). Verificar con tests unitarios con dobles en memoria (SKU inexistente, stock insuficiente, fecha por defecto del reloj).
- [x] 4.3 Crear `application/cargas.js` (`previsualizar`, `aplicar` y `plantilla`) usando `validarFilasCarga`, el lector y la unidad de trabajo. Cambiar `cargas.test.js` para que los tests de `validarCarga` llamen al caso de uso construido con los repositorios reales (solo cambian import y construcción, no las aserciones). Verificar que esos tests pasan.
- [x] 4.4 Crear `application/dashboard.js` (delegación con `hoy` del reloj). Verificar con un test unitario que pasa la fecha del reloj y los días al repositorio.

## 5. Borde HTTP y composición

- [x] 5.1 Crear `interfaces/http/esquemas.js` (esquemas zod movidos sin cambios), `interfaces/http/errores.js` (`ErrorApi`, traducción de `ErrorDominio` por tipo, `ZodError`, body-parser, multer y red de seguridad de códigos de Postgres) y actualizar las rutas de import de `errores.test.js`. Verificar que `errores.test.js` pasa sin cambiar sus aserciones.
- [x] 5.2 Crear `interfaces/http/rutas/*` y `interfaces/http/crearApp.js` sobre los casos de uso, y convertir `src/app.js` en la raíz de composición que exporta `createApp()`. Verificar que `npm test -w server` pasa completo sin cambios en `helpers.js` ni en los tests HTTP, y ejecutar 5 veces los tests de concurrencia (`-t "simultáne|concurrencia"`).
- [x] 5.3 Borrar `routes/`, `cargas/`, `validacion/`, `errores.js`, `db.js`, `config.js`, `migraciones.js` y `seed/` antiguos. Verificar que `server/src/` solo tiene `index.js`, `app.js`, `migrate.js`, `seed.js` y las cuatro capas, y que `npm test -w server` y `arquitectura.test.js` pasan.

## 6. Frontend: capa api

- [x] 6.1 Dividir `client/src/api.js` en `api/cliente.js`, un módulo por recurso y `api/index.js`, que exporta el mismo objeto `api`, `ErrorApi` y `URL_PLANTILLA`. Actualizar los imports del código y las rutas de `vi.mock` e `import` de los tests a `../src/api/index.js`. Verificar que `npm test -w client` pasa completo.

## 7. Frontend: features

- [x] 7.1 Mover `Aviso`, `Campo` y `formato.js` a `compartido/`, y extraer `hoyLocal` a `compartido/fechas.js`. Verificar que `npm test -w client` pasa (solo con cambios de rutas de import en los tests).
- [x] 7.2 Mover las pantallas a `features/productos`, `features/movimientos`, `features/cargas` y `features/dashboard` (con `GraficoBarras` y `CampoDias`), actualizar `App.jsx` y borrar `pages/` y `components/`. Verificar que `npm test -w client` pasa y que `vite build` compila.
- [x] 7.3 Agregar `client/test/arquitectura.test.js` (ninguna llamada a `fetch(` ni URL `/api` fuera de `src/api/`, y ninguna feature importa otra feature). Verificar que pasa y que falla si se agrega a propósito un `fetch` en una feature (probarlo y revertirlo).

## 8. Documentación y verificación final

- [x] 8.1 Escribir `docs/arquitectura.md`: diagrama de capas, regla de dependencias, qué va en cada carpeta del servidor y del cliente, recorrido de "registrar un movimiento" de la ruta a la base, dónde agregar una funcionalidad nueva, las excepciones conscientes (traducción de códigos de Postgres en el borde, SQL del dashboard en el repositorio) y cómo se hacen cumplir las reglas (tests de arquitectura). Enlazarlo desde el `README.md`. Verificar que cada ruta de archivo citada en el documento existe.
- [x] 8.2 Verificación final: el guion de 1.1 da salidas idénticas a la línea base; `npm test` pasa con los tests de la línea base más los nuevos; `git diff -U0 HEAD -- server/test client/test | grep -E '^[+-].*expect\('` no devuelve nada, y el único cambio de aserción es el aprobado en `leerArchivo.test.js`; `npm audit` igual que la línea base; captura de las cuatro pantallas sin diferencias visibles; y `openspec validate arquitectura-limpia --strict` sin errores.
