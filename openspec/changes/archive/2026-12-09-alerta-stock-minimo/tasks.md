# Tareas

## 1. Línea base y base de datos

- [x] 1.1 Registrar la línea base: correr `npm test` y anotar los totales del servidor y del cliente. Verificar que todo pasa antes de empezar. *Línea base: servidor 369 tests en 27 archivos, cliente 84 tests en 11 archivos; todo pasa.*
- [x] 1.2 Crear la migración que agrega `productos.stock_minimo integer NULL` con `CHECK (stock_minimo >= 0)` (decisión 1). Verificar:
  - en `inventario_test`, `npm run migrate` aplica y `npm run migrate -- down 1` revierte, sin errores;
  - en `inventario`, `npm run migrate` aplica sin perder datos: el número de productos y de movimientos es igual antes y después. **No** usar `seed --reset` ni borrar datos (CLAUDE.md);
  - un test en `server/test/restricciones.test.js` comprueba que la base rechaza `stock_minimo = -1`.

## 2. Dominio

- [x] 2.1 Crear `server/src/domain/reabastecimiento.js` con `porReabastecer`, `faltantes` y `compararUrgencia` (decisión 2). Agregar `stockMinimo` (por defecto `null`) a `Producto`, con su validación (entero entre 0 y `MAX_ENTERO`, o `null`). Verificar con `server/test/dominio/reabastecimiento.test.js`:
  - sin mínimo; stock por debajo, igual y por encima del mínimo; mínimo 0 con stock 0;
  - el orden "A-1", "B-1", "C-1" y el empate "E-1" antes que "D-1" de la spec `reabastecimiento`;
  - un mínimo inválido (-1, 2.5, texto) se rechaza.
- [x] 2.2 Extender `validarFilasCarga` en `domain/carga.js`: `STOCK_MINIMO_INVALIDO` por fila, `STOCK_MINIMO_DISTINTO` por grupo, y `stockMinimoActual` y `stockMinimoNuevo` en las filas válidas y `stockMinimo` en los grupos (decisión 5). Verificar con casos nuevos en `server/test/dominio/carga.test.js`:
  - mínimo válido, vacío e inválido;
  - SKU repetido con el mismo mínimo (válido) y con mínimos distintos (error);
  - los casos existentes siguen pasando sin cambiar sus aserciones.

## 3. Infraestructura y casos de uso

- [x] 3.1 Repositorio de productos:
  - los `SELECT` incluyen `stock_minimo AS "stockMinimo"`;
  - `crear` acepta `stockMinimo`;
  - `actualizar` solo cambia `stock_minimo` cuando viene en los datos, y permite `NULL` (decisión 4);
  - nuevo método `guardarMinimos`;
  - `buscarPorSkus` y `bloquearPorSkus` devuelven el mínimo.

  Verificar con tests de integración en `server/test/repositorios.test.js` contra `inventario_test`: crear con y sin mínimo, cambiarlo, quitarlo con `null`, y que editar solo el nombre no toque el mínimo.
- [x] 3.2 Agregar `reabastecer()` al repositorio del dashboard (filtro en SQL) y `porReabastecer()` a `application/dashboard.js`, que ordena con `compararUrgencia` y devuelve `{ total, productos }` con `faltantes`. Declarar el puerto en `application/puertos.js`. Verificar con `server/test/aplicacion/dashboard.test.js`, con un repositorio falso.
- [x] 3.3 En `application/catalogo.js`, el alta y la edición pasan `stockMinimo` (en el alta, ausente equivale a `null`; en la edición, ausente significa no tocar y `null` significa quitar). Verificar con `server/test/aplicacion/catalogo.test.js`.
- [x] 3.4 En `application/cargas.js`, `aplicar` llama a `guardarMinimos` dentro de la misma unidad de trabajo, después de `guardarStocks`. Verificar con `server/test/aplicacion/cargas-autor.test.js` o un test nuevo:
  - los mínimos se guardan al aplicar una carga válida;
  - con una fila con error no se guarda ningún mínimo ni movimiento.
- [x] 3.5 En el lector (`leerArchivo.js`), reconocer la columna `stock_minimo` o `stockminimo`, con celda vacía igual a `''` y sin el campo si la columna falta. Verificar con `server/test/leerArchivo.test.js`: CSV con `Stock Minimo`, `.xlsx` con `stock_minimo`, y un archivo sin la columna (las filas no traen `stockMinimo`).

## 4. API HTTP

- [x] 4.1 Esquemas zod:
  - `stockMinimo` en `alta` y en `edicion` (`nullable().optional()`, entero entre 0 y `MAX_ENTERO`);
  - `stockMinimo` opcional por fila en `aplicarCarga`.

  Verificar con `server/test/productos.test.js` (HTTP con sesión de admin):
  - alta con mínimo 8, que devuelve stock 0 y `porReabastecer: true`;
  - mínimo -1, que responde 400;
  - edición a 12 y luego a `null`;
  - un operador que cambia el mínimo recibe 403 `SIN_PERMISO`.
- [x] 4.2 Ruta `GET /api/dashboard/reabastecer` en `rutas/dashboard.js`. Verificar con `server/test/dashboard.test.js`:
  - un operador recibe la lista ordenada y el total;
  - sin sesión responde 401 `NO_AUTENTICADO`;
  - después de una entrada que supera el mínimo, el producto deja de aparecer.
- [x] 4.3 Carga masiva por HTTP. Verificar con `server/test/cargas.test.js`:
  - una vista previa con "CAM-001,10,8" muestra el mínimo actual y el nuevo, y no cambia el producto;
  - aplicarla deja el stock en 15 y el mínimo en 8;
  - la celda vacía conserva el mínimo;
  - los mínimos distintos para un mismo SKU impiden aplicar la carga.
- [x] 4.4 Correr todos los tests del servidor y la prueba de arquitectura. Verificar que `npm test` en `server` pasa y que las aserciones existentes solo cambiaron para incluir `stockMinimo` y `porReabastecer` en las respuestas completas de productos. Anotar cuáles. *Servidor: 439 tests en 29 archivos, todo pasa. Única aserción existente ajustada: `buscarPorSku devuelve el producto con su categoría` en `server/test/repositorios.test.js` (agrega `stockMinimo: null` y `porReabastecer: false`). En `test/aplicacion/dobles.js` los dobles ganan `stockMinimo`.*

## 5. Interfaz

- [x] 5.1 `api/productos.js` y `api/dashboard.js`: enviar `stockMinimo` y agregar `dashboardReabastecer()`. Verificar con `client/test/api.test.js`.
- [x] 5.2 `ProductoForm.jsx`: campo "Stock mínimo (opcional)", vacío = `null` en la edición, carga el valor actual al editar. Verificar con `client/test/ProductoForm.test.jsx`: alta con mínimo, edición que lo quita y el error de campo para -1.
- [x] 5.3 `ProductosLista.jsx` y `estilos.css`: columna "Mínimo" y la fila `fila-alerta` en rojo con la etiqueta "Por reabastecer" (decisión 6). Verificar con `client/test/ProductosLista.test.jsx`: la fila de "ZAP-001" lleva la etiqueta y la de "ZAP-002" no. Comprobar el contraste AA del rojo. *Contraste de `--peligro` (#c0262d) sobre #fdecec: 5,17:1.*
- [x] 5.4 `Dashboard.jsx`: sección "Por reabastecer" con el total, una tabla en orden de urgencia, enlaces a movimientos y un mensaje cuando no hay productos. Verificar con `client/test/Dashboard.test.jsx`: con productos y vacío.
- [x] 5.5 `CargaMasiva.jsx`: columna "Mínimo" en la vista previa ("5 → 8" cuando cambia) y una nota sobre la columna opcional `stock_minimo`. Verificar con `client/test/CargaMasiva.test.jsx`.
- [x] 5.6 Correr todos los tests del cliente y la prueba de arquitectura. Verificar que `npm test` en `client` pasa. *Cliente: 97 tests en 11 archivos, todo pasa; `vite build` compila. Los mocks de la API en `Dashboard.test.jsx`, `App.test.jsx` y `Sesion.test.jsx` ganan `dashboardReabastecer` (solo preparación, sin cambiar aserciones).*

## 6. Datos de ejemplo y documentación

- [x] 6.1 `sembrar.js`: asignar mínimos deterministas a unos 8 productos, de modo que algunos queden por reabastecer y otros no (decisión 7). Verificar con `server/test/seed.test.js` contra `inventario_test`: hay productos con mínimo, al menos uno por reabastecer, y la coherencia del stock sigue pasando. No sembrar en `inventario`.
- [x] 6.2 Actualizar `docs/arquitectura.md` con `domain/reabastecimiento.js` y la ruta nueva, y el README si menciona las columnas de la carga masiva. Verificar que los archivos mencionados existen.

## 7. Verificación integral

- [x] 7.1 Correr `npm test` en la raíz y `openspec validate alerta-stock-minimo --strict`. Verificar que todo pasa y comparar los totales con la línea base de 1.1. *Servidor: 440 tests en 29 archivos (línea base 369 en 27). Cliente: 97 en 11 (línea base 84 en 11). Todo pasa y la validación estricta es correcta.*
- [x] 7.2 Prueba manual con `npm run dev` sobre la base `inventario`, sin resembrar:
  - como admin, fijar un mínimo y verlo en rojo en `/productos` y en la tarjeta del dashboard;
  - registrar una entrada que supere el mínimo y comprobar que desaparece de la tarjeta;
  - como operador, ver la tarjeta y no poder editar el mínimo.

  Lo confirma el usuario. *Confirmada por el usuario el 2026-12-09.*

## Workflow follow-up

- Cuando 7.1 pase y falte la prueba manual de 7.2, pasar la historia de Jira a "Pruebas" (CLAUDE.md).
- Archivar con `/openspec-archive-change` cuando el usuario confirme la prueba manual. Al archivar, comentar el resumen en la historia y pasarla a "Listo".
