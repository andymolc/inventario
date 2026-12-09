# Diseño: alerta-stock-minimo

## Context

- El stock vive en `productos.stock` y solo lo cambian los movimientos (`domain/producto.js`, `application/movimientos.js` y `application/cargas.js`). El mínimo es un dato del producto, no un movimiento, así que no toca esa regla.
- El backend está en capas (ver `docs/arquitectura.md`): las reglas van en `domain/`, los casos de uso en `application/`, el SQL en `infrastructure/` y zod y Express en `interfaces/http/`. La prueba de dependencias (`server/test/arquitectura.test.js`) vigila que el dominio no importe infraestructura.
- La edición de productos ya exige el permiso `productos.editar` (solo admin) y el dashboard `dashboard.ver` (admin y operador). No hacen falta permisos nuevos.
- La carga masiva valida en `domain/carga.js` (`validarFilasCarga`), que comparten la vista previa y la aplicación. La aplicación revalida con los productos bloqueados (`bloquearPorSkus`) dentro de `uow.ejecutar`.
- El lector (`leerArchivo.js`) ya ignora las columnas extra; hoy devuelve `{ fila, sku, cantidad }`.

## Goals / Non-Goals

**Goals:**
- Una sola definición de "por reabastecer" y de su orden, en el dominio, probada sin base de datos.
- Que el mínimo de la carga masiva sea todo o nada junto con los movimientos.

**Non-Goals:**
- Paginar la lista de reabastecimiento: con el volumen actual (decenas o cientos de productos) se devuelve completa.
- Cambiar la plantilla CSV o el contrato de las cargas existentes que no traen la columna.

## Decisions

1. **Columna `productos.stock_minimo integer NULL CHECK (stock_minimo >= 0)`** en una migración nueva.
   - `NULL` significa "sin mínimo" y es el valor de todos los productos existentes, así que la migración no reescribe datos.
   - Alternativa descartada: una tabla aparte de umbrales. No aporta nada mientras haya un solo mínimo por producto.
   - El tope superior es `MAX_ENTERO` (el mismo que el stock), validado en zod y en el dominio.

2. **Regla y orden en el dominio: `domain/reabastecimiento.js`.**
   - `porReabastecer(producto)` → `minimo !== null && stock <= minimo`.
   - `faltantes = minimo - stock`.
   - `compararUrgencia(a, b)`: compara la cobertura con productos cruzados (`a.stock * b.minimo` contra `b.stock * a.minimo`) para no dividir. El mínimo 0 solo entra con stock 0, y se trata como cobertura 0 (antes del producto cruzado, para no comparar 0 contra 0). Los empates se resuelven por faltantes (descendente) y luego por SKU.
   - Alternativa descartada: ordenar en SQL con `stock::numeric / NULLIF(stock_minimo, 0)`. Funciona, pero deja la regla fuera del dominio y sin tests sin base de datos.
   - El repositorio filtra en SQL (`WHERE stock_minimo IS NOT NULL AND stock <= stock_minimo`) para no traer todo el catálogo. El caso de uso ordena con `compararUrgencia`.

3. **API del dashboard: `GET /api/dashboard/reabastecer`** → `{ total, productos: [{ sku, nombre, categoria, stock, stockMinimo, faltantes }] }`.
   - Sigue el patrón de `/categorias`, `/rotacion` y `/estancados`, con el mismo permiso `dashboard.ver` que ya aplica `permisosRutas.js` al prefijo.

4. **Productos: el campo se llama `stockMinimo` en la API** (`null` si no tiene).
   - zod: `z.number().int().min(0).max(MAX_ENTERO).nullable().optional()`.
     - En el alta, ausente equivale a `null`.
     - En la edición, ausente significa "no tocar" y `null` significa "quitar".
   - `repositorio.actualizar` hoy usa `COALESCE`, que no permite poner `NULL`. Se cambia a un `UPDATE` que solo incluye `stock_minimo` cuando viene en los datos (`'stockMinimo' in datos`).
   - `Producto` gana `stockMinimo` y un getter `porReabastecer`. El listado lo devuelve calculado, para que la interfaz no repita la regla.

5. **Carga masiva:**
   - **Lector:** si el encabezado normalizado incluye `stock_minimo` o `stockminimo` (el normalizador ya quita los espacios, así que "Stock Minimo" se convierte en `stockminimo`), cada fila gana `stockMinimo`: número o texto, y `''` si la celda está vacía. Si la columna no existe, la fila no trae el campo.
   - **Dominio (`validarFilasCarga`):**
     - Error `STOCK_MINIMO_INVALIDO` por fila (reutiliza la validación del entero, aceptando el 0).
     - Por grupo de SKU, si hay más de un valor no vacío distinto, error `STOCK_MINIMO_DISTINTO` en esas filas.
     - Cada fila válida gana `stockMinimoActual` y `stockMinimoNuevo`, y cada grupo, `stockMinimo` (o `undefined`).
   - **Aplicación:** dentro de la misma `uow.ejecutar`, después de `guardarStocks`, se llama a `repo.guardarMinimos([{ id, stockMinimo }])` para los grupos que lo traen. Si algo falla, el rollback deshace también los mínimos.
   - **Esquema `aplicarCarga`:** acepta `stockMinimo: z.union([z.number(), z.string()]).optional()` por fila, porque las filas vuelven tal como las devolvió la vista previa.

6. **Interfaz:**
   - `ProductoForm`: campo numérico "Stock mínimo (opcional)". Vacío se envía como `null` en la edición y no se envía en el alta.
   - `ProductosLista`: columna "Mínimo". Si `porReabastecer` es verdadero, la fila lleva la clase `fila-alerta` y una etiqueta visible "Por reabastecer" junto al stock. El color no es la única señal (accesibilidad).
   - `Dashboard`: sección "Por reabastecer" arriba de las dos columnas existentes, con el total destacado y una tabla con el mismo estilo que las otras.
   - `CargaMasiva`: columna "Mínimo", que muestra "5 → 8" cuando cambia, y una nota que explica la columna opcional.
   - Estilos en `estilos.css` usando las variables de color existentes y un rojo con contraste AA.

7. **Datos de ejemplo:** `sembrar.js` asigna mínimos a unos 8 de los 30 productos, de modo que algunos queden por reabastecer y otros no. Es determinista, como el resto de la semilla. El seed sigue escribiendo solo en la base de desarrollo.

## Risks / Trade-offs

- [El orden se calcula en memoria y no en SQL] → Solo se traen los productos ya filtrados por reabastecer, que son pocos. Si crecen mucho, se puede llevar el orden a SQL manteniendo los tests del dominio como referencia.
- [La plantilla no muestra la columna `stock_minimo`, así que es menos visible] → La pantalla de carga lo explica en una nota. Cambiar la plantilla rompería el escenario existente de "Descargar plantilla".
- [El `UPDATE` dinámico de productos puede dar SQL frágil] → Se arma con una lista fija de columnas permitidas y parámetros posicionales, nunca con texto del usuario.
- [Los tests existentes de productos comparan respuestas exactas] → Las respuestas ganan `stockMinimo` y `porReabastecer`. Si alguna aserción compara el objeto completo, se ajusta solo para incluir los campos nuevos y se indica en tasks.

## Migration Plan

1. `npm run migrate` aplica la migración nueva en `inventario` y en `inventario_test`. Solo agrega una columna que admite nulos; no borra datos.
2. Rollback: la migración `down` elimina la columna. Se pierden solo los mínimos cargados.
3. No hay que volver a sembrar datos. `npm run seed` sin `--reset` se niega a correr si ya hay productos, así que en la base `inventario` los mínimos de ejemplo solo aparecen si el usuario decide resembrar. Nunca usar `--reset` sobre `inventario` sin preguntar (CLAUDE.md). Los mínimos se pueden fijar a mano desde la edición de productos o con una carga masiva.
