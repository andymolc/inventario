# Propuesta: alerta-stock-minimo

Jira: [IN-8](https://niriun.atlassian.net/browse/IN-8)

## Why

Hoy nadie avisa cuando un producto se está quedando sin unidades: hay que revisar la lista de productos fila por fila y adivinar cuánto es "poco" para cada uno. Con un stock mínimo por producto, el sistema puede señalar qué hay que reabastecer y en qué orden, antes de que se agote.

## What Changes

**Stock mínimo del producto**

- Cada producto puede tener un **stock mínimo** opcional: un entero entre 0 y el máximo permitido, o vacío (sin mínimo).
- Lo fija y lo cambia un **admin** al crear o editar el producto; también puede quitarlo. El operador lo ve pero no lo edita (la edición de productos ya es solo de admin).
- El stock mínimo **no cambia el stock**: es solo un umbral. El stock sigue cambiando únicamente con movimientos.
- Un producto está **por reabastecer** cuando tiene mínimo y su stock actual está **en o por debajo** de él. Con mínimo 0, solo cuando el stock es 0.

**Dashboard: tarjeta "Por reabastecer"**

- Nueva sección en el dashboard con los productos por reabastecer: SKU, nombre, categoría, stock, mínimo y unidades que faltan para llegar al mínimo.
- **Orden por urgencia (cobertura):** primero los de menor proporción stock/mínimo (los de stock 0 siempre arriba); a igual proporción, los que más unidades faltan; luego por SKU.
- Muestra la cantidad total de productos por reabastecer. Si no hay ninguno, lo dice.
- La ve cualquier usuario con permiso para ver el dashboard (admin y operador).

**Lista de productos**

- Nueva columna "Mínimo" (vacía si el producto no tiene).
- Las filas de productos por reabastecer se marcan en **rojo**, con un texto o ícono accesible ("Por reabastecer") además del color.

**Carga masiva**

- Columna opcional `stock_minimo` en el archivo, en Carga y en Descarga.
  - Celda con un entero ≥ 0: fija ese mínimo en el producto, en la misma transacción que los movimientos.
  - Celda vacía o columna ausente: no cambia el mínimo.
  - Valor inválido (negativo, decimal, texto): error en la fila.
  - Un SKU repetido con mínimos distintos: error en esas filas. Con el mismo mínimo, es válido.
- `cantidad` sigue siendo obligatoria en cada fila.
- La vista previa muestra el mínimo actual y el nuevo cuando la fila lo cambia.
- La plantilla descargable no cambia (`sku,cantidad`); la pantalla de carga explica la columna opcional.

**Fuera de alcance**

- Notificaciones por correo u otros canales.
- Mínimos por categoría o calculados automáticamente.
- Filas de la carga masiva que solo cambian el mínimo sin registrar un movimiento.
- Historial de cambios del mínimo.

## Capabilities

### New Capabilities

- `reabastecimiento`: el stock mínimo opcional de cada producto, la regla de "por reabastecer", el orden por urgencia y la consulta de productos por reabastecer.

### Modified Capabilities

- `catalogo-productos`:
  - el alta y la edición aceptan el stock mínimo;
  - la consulta de productos lo devuelve y la lista marca los productos por reabastecer.
- `dashboard-inventario`: nueva sección "Por reabastecer".
- `carga-masiva`:
  - el formato del archivo admite la columna opcional `stock_minimo`;
  - la vista previa y la aplicación la validan y la aplican.

## Impact

- **Base de datos:** una migración agrega `productos.stock_minimo integer NULL` con `CHECK (stock_minimo >= 0)`. No modifica ni borra datos: los productos existentes quedan sin mínimo.
- **API:**
  - `POST /api/productos` y `PATCH /api/productos/:sku` aceptan `stockMinimo` (entero ≥ 0 o `null`); las respuestas de productos lo incluyen.
  - Nueva ruta `GET /api/dashboard/reabastecer` (permiso `dashboard.ver`).
  - La vista previa y la aplicación de la carga masiva leen y devuelven `stockMinimo` por fila.
- **Servidor:**
  - `domain/`: stock mínimo en `Producto`, regla "por reabastecer" y orden por urgencia; validación del mínimo en `carga.js`.
  - `application/`: catálogo, cargas y dashboard.
  - `infrastructure/`: repositorios de productos y dashboard, lector de archivos y datos de ejemplo (`npm run seed` asigna mínimos a algunos productos).
  - `interfaces/http/`: esquemas zod y la ruta del dashboard.
- **Cliente:**
  - `ProductoForm.jsx` (campo mínimo);
  - `ProductosLista.jsx` (columna y marca roja);
  - `Dashboard.jsx` (sección nueva);
  - `CargaMasiva.jsx` (columna en la vista previa y nota);
  - `api/` y `estilos.css`.
- **Sin dependencias nuevas.**
