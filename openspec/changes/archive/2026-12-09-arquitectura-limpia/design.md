# Diseño

## Contexto

Estado actual (observado en el código):
- **Servidor** (`server/src/`, unas 1100 líneas):
  - `routes/*.js` combina en cada archivo validación con zod, reglas del negocio y SQL.
  - `cargas/validar.js` mezcla la validación de una carga con una consulta a la base.
  - `errores.js` define `ErrorApi`, que lleva el estado HTTP, y traduce errores de Postgres (`23505`, `23514`, `23503`, `22003`).
  - `config.js` incluye `hoyNegocio()`.
  - `db.js` expone `pool`, `query` y `conTransaccion`.
  - `seed/sembrar.js`, `migraciones.js` y `validacion/fecha.js` completan el resto.
- **Regla "stock nunca negativo":** hoy vive en SQL, en un `UPDATE ... WHERE stock + delta >= 0` dentro de `routes/movimientos.js`, en `cargas/validar.js` y en el `CHECK` de la tabla.
- **Cliente** (`client/src/`): `pages/` plano con 5 pantallas, `components/` con 4 componentes y un único `api.js`. `CargaMasiva.jsx` importa `hoyLocal` desde `pages/Movimientos.jsx`.
- **Tests:** 133 del servidor y 39 del cliente.
  - En el servidor, la mayoría prueba por HTTP con supertest usando `createApp()` de `src/app.js`. Algunos importan módulos internos: `db.js`, `config.js`, `errores.js`, `cargas/validar.js`, `cargas/leerArchivo.js` y `seed/sembrar.js`.
  - En el cliente, se mockea `../src/api.js` con `vi.mock` y se importan las páginas desde `../src/pages/`.

El motivo está en proposal.md. No hay cambios de requisitos: las specs principales describen el comportamiento que se debe conservar.

## Objetivos / No objetivos

**Objetivos:**
- Las reglas del negocio viven en el dominio y se pueden probar sin base de datos ni HTTP.
- Las dependencias van de afuera hacia adentro: `interfaces` → `application` → `domain`, e `infrastructure` → `application`/`domain`. Una prueba automática hace cumplir esa regla.
- Respuestas idénticas a las actuales para todas las rutas, incluidos los mensajes y códigos de error.
- Una pantalla del frontend no conoce `fetch` ni las URLs de la API.

**No objetivos:**
- Cambiar el SQL de las consultas del dashboard o de la carga más allá de moverlo de lugar.
- Clases para todo. Se usan funciones y fábricas, y clases solo donde hay estado con reglas (`Producto`) o jerarquía (`ErrorDominio`).
- Un contenedor de inyección de dependencias: la composición se hace a mano en un solo archivo.

## Decisiones

### 1. Estructura del servidor

```
server/src/
├── index.js                  # arranca el servidor (sin cambios de rol)
├── app.js                    # raíz de composición: createApp() conecta infraestructura → casos de uso → HTTP
├── migrate.js, seed.js       # CLIs de npm (sin cambios de rol)
├── domain/                   # JS puro: no importa nada fuera de domain/
│   ├── errores.js            # ErrorDominio y ErrorValidacion, NoEncontrado, Conflicto (+ helpers)
│   ├── producto.js           # normalizarSku, normalizarNombre, mismoSku, clase Producto
│   ├── movimiento.js         # TIPOS, MAX_ENTERO, cantidadValida, delta
│   ├── fecha.js              # esFechaReal, esFutura(fecha, hoy)
│   └── carga.js              # validarFilasCarga(): validación pura de una carga masiva
├── application/              # casos de uso; importa solo domain/ y sus propios puertos
│   ├── puertos.js            # contratos (JSDoc) de repositorios, unidad de trabajo, reloj y lector de archivos
│   ├── catalogo.js           # categorías y productos: listar, obtener, crear, editar, eliminar
│   ├── movimientos.js        # registrar movimiento, historial
│   ├── cargas.js             # previsualizar, aplicar, plantilla
│   └── dashboard.js          # unidades por categoría, alta rotación, estancados
├── infrastructure/           # implementa los puertos; puede importar pg, exceljs, csv-parse, node-pg-migrate
│   ├── config.js
│   ├── reloj.js              # hoyNegocio() con TZ_NEGOCIO
│   ├── db/pool.js            # pool, query, conTransaccion (lo que hoy es db.js)
│   ├── db/migraciones.js
│   ├── db/unidadDeTrabajo.js # ejecutar(fn) con repositorios ligados a la transacción
│   ├── repositorios/         # categorias.js, productos.js, movimientos.js, dashboard.js (SQL)
│   ├── archivos/leerArchivo.js
│   └── seed/sembrar.js
└── interfaces/http/          # Express, multer y zod: borde de entrada
    ├── crearApp.js           # arma Express a partir de los casos de uso
    ├── esquemas.js           # esquemas zod de entrada (los mismos mensajes que hoy)
    ├── errores.js            # ErrorApi, manejadorErrores, rutaNoEncontrada, erroresSubida
    └── rutas/                # categorias, productos, movimientos, cargas, dashboard
```

Se mantiene `src/app.js` exportando `createApp()` sin argumentos, con el cableado real. Así `test/helpers.js` y `index.js` no cambian. `createApp(dependencias)` acepta reemplazos opcionales para tests futuros.

### 2. Reglas de dependencia, verificadas por un test
`server/test/arquitectura.test.js` recorre los `import` de cada archivo de `src/` y falla si:
- `domain/` importa algo fuera de `domain/`, incluido cualquier paquete npm;
- `application/` importa algo fuera de `application/` y `domain/`, o un paquete npm;
- `domain/` o `application/` importan `infrastructure/` o `interfaces/`;
- `interfaces/` importa `pg` o `infrastructure/`. Solo la raíz de composición (`app.js`) y los CLIs conectan las capas.

En el cliente, `client/test/arquitectura.test.js` falla si un archivo fuera de `src/api/` usa `fetch(` o contiene la cadena `'/api`, salvo la constante `URL_PLANTILLA`, que se exporta desde `api/`.
- *Alternativa:* `eslint-plugin-boundaries` o `dependency-cruiser`. Se descarta: suman dependencias y configuración para algo que cabe en un test de unas 60 líneas sin librerías.

### 3. Errores del dominio sin HTTP
- `domain/errores.js` define `ErrorDominio(codigo, mensaje, detalles)` y tres subclases: `ErrorValidacion`, `NoEncontrado` y `Conflicto`, con helpers `validacion()`, `noEncontrado()` y `conflicto()`. Los códigos y mensajes son exactamente los actuales (`STOCK_INSUFICIENTE`, `SKU_DUPLICADO`, `STOCK_NO_EDITABLE`, `SKU_NO_EDITABLE`, `PRODUCTO_CON_MOVIMIENTOS`, `CARGA_CON_ERRORES`, `FORMATO_NO_SOPORTADO`, etc.).
- `interfaces/http/errores.js` traduce por tipo: validación → 400, no encontrado → 404, conflicto → 409.
- El mismo archivo conserva `ErrorApi` (error con estado HTTP explícito) para lo que es propio de HTTP, como "ruta no encontrada" y archivo demasiado grande en multer, además de la traducción de `ZodError`, de los errores de body-parser y, como red de seguridad, de los códigos de Postgres. Esto último se hace por código de error (cadenas), sin importar `pg`, exactamente como hoy, para que un `23505` o un `23514` que llegue por una carrera siga respondiendo 409 con el mismo mensaje.
- *Alternativa:* que cada repositorio traduzca los errores de pg a errores del dominio. Es más puro, pero duplica la traducción en cada repositorio y cambia lo que prueba `errores.test.js`. Se mantiene la red de seguridad en el borde HTTP.

### 4. Validación de entrada en el borde, invariantes en el dominio
- Los esquemas zod se mueven sin cambios a `interfaces/http/esquemas.js`. Ellos producen hoy los mensajes y `detalles` de los 400 (por ejemplo `[{ campo: 'nombre', mensaje: 'El nombre es obligatorio' }]`), y conservarlos tal cual es la forma más segura de no cambiar el contrato.
- El dominio vuelve a comprobar sus invariantes (SKU no vacío, cantidad entera mayor que 0, fecha no futura, stock no negativo) y lanza `ErrorValidacion` o `Conflicto` con los mismos códigos. Así un caso de uso llamado desde otro borde, como el seed o un test, no puede romper las reglas.
- El dominio no usa zod: queda sin dependencias de npm.

### 5. Movimiento individual: bloqueo de fila y regla en la entidad
Hoy la regla vive en un `UPDATE` condicional. El caso de uso `registrarMovimiento` pasa a:
1. `uow.ejecutar(async ({ productos, movimientos }) => { ... })` abre una transacción.
2. `productos.bloquearPorSku(sku)` hace `SELECT ... WHERE lower(sku) = lower($1) FOR UPDATE` y devuelve un `Producto`, o `null` → `NoEncontrado` con el mensaje actual.
3. `producto.aplicarMovimiento(tipo, cantidad)` calcula el nuevo stock. Si queda negativo, lanza `Conflicto('STOCK_INSUFICIENTE', 'Stock insuficiente: hay N disponibles y se pidió una salida de M', { disponible: N })`, el mismo mensaje que hoy. Si supera `MAX_ENTERO`, lanza el error de fuera de rango.
4. `productos.guardarStock(producto)` y `movimientos.insertar(...)`, y luego commit.

El `FOR UPDATE` serializa las salidas simultáneas igual que el `UPDATE` condicional, y el `CHECK (stock >= 0)` sigue como segunda barrera. Los tests de concurrencia existentes (dos salidas de 3 con stock 5; doce salidas de 1 con stock 5; carga masiva más salida individual) son la verificación.
- *Alternativa:* conservar el `UPDATE` condicional en el repositorio. Funciona, pero la regla quedaría en SQL y fuera del dominio, que es justo lo que se quiere corregir.

### 6. Carga masiva: validación pura más bloqueo en el repositorio
- `domain/carga.js` exporta `validarFilasCarga({ tipo, filas, productosPorSku })`: la lógica actual de `cargas/validar.js` sin la consulta (cantidades, SKU vacío, agrupación y avisos `SKU_REPETIDO`, inexistentes, stock contra el total, resumen y grupos). Mismos códigos, mensajes y forma de respuesta.
- `application/cargas.js`:
  - `previsualizar({ tipo, fecha, archivo })`: `lector.leer(buffer, nombre)` → `productos.buscarPorSkus(claves)` → `validarFilasCarga`.
  - `aplicar({ tipo, fecha, filas })`: dentro de `uow.ejecutar`, `productos.bloquearPorSkus(claves)` (`FOR UPDATE` ordenado por id) → `validarFilasCarga` → si hay errores, `Conflicto('CARGA_CON_ERRORES', ...)` con la vista recalculada; si no, `productos.guardarStocks` y `movimientos.insertarVarios` (`INSERT ... unnest`).
  - `plantilla()`: devuelve el contenido CSV actual.
- El lector de archivos es un puerto: `infrastructure/archivos/leerArchivo.js` lo implementa sin cambios de lógica. Sus errores de formato pasan a ser `ErrorValidacion` con los mismos códigos.

### 7. Catálogo y dashboard
- `application/catalogo.js` concentra las reglas que hoy están en `routes/productos.js`:
  - categoría existente;
  - SKU duplicado sin distinguir mayúsculas;
  - stock no fijable en el alta (salvo 0) ni editable;
  - SKU no editable;
  - no eliminar un producto con movimientos.

  Los textos son los actuales.
- `application/dashboard.js` es delgado: recibe `dias` y `hoy` del reloj y delega en `repositorios/dashboard.js`, con el mismo SQL de hoy. Allí no hay reglas de dominio que mover; el SQL es la consulta.

### 8. Unidad de trabajo y repositorios
- `infrastructure/db/unidadDeTrabajo.js`: `crearUnidadDeTrabajo(pool)` → `{ ejecutar(fn) }`. Abre `BEGIN`, crea los repositorios con el cliente de la transacción, llama a `fn(repos)` y hace commit o rollback (la misma lógica que `conTransaccion`).
- Los repositorios se crean con una fábrica `crearRepositorioX(db)`, donde `db` es el pool o un cliente con `query()`, y devuelven objetos planos o entidades `Producto`.
- Para las lecturas fuera de transacción, la raíz de composición crea los repositorios con el pool.

### 9. Estructura del cliente

```
client/src/
├── main.jsx, App.jsx, estilos.css   # App.jsx solo cambia sus imports
├── api/
│   ├── cliente.js           # pedir(), ErrorApi (lo que hoy está al inicio de api.js)
│   ├── categorias.js, productos.js, movimientos.js, cargas.js, dashboard.js
│   └── index.js             # export const api = { ...todas las funciones de hoy }, ErrorApi, URL_PLANTILLA
├── compartido/
│   ├── Aviso.jsx, Campo.jsx
│   ├── formato.js           # formatoNumero
│   └── fechas.js            # hoyLocal (sale de pages/Movimientos.jsx)
└── features/
    ├── productos/  ProductosLista.jsx, ProductoForm.jsx
    ├── movimientos/ Movimientos.jsx
    ├── cargas/     CargaMasiva.jsx
    └── dashboard/  Dashboard.jsx, GraficoBarras.jsx, CampoDias.jsx
```

- `api/index.js` exporta el mismo objeto `api` con las mismas funciones y nombres que hoy. Los tests siguen mockeándolo igual; solo cambia la ruta del `vi.mock` a `../src/api/index.js`.
- Una feature puede importar `api/` y `compartido/`, nunca otra feature. Si dos features necesitan algo, va a `compartido/`.
- Los tests del cliente se quedan en `client/test/`. Moverlos junto a cada feature sería más cambio sin beneficio para esta reestructuración.

### 10. Cómo se garantiza "sin cambios de comportamiento"
1. **Respuestas de referencia:** antes de mover nada, con `npm run seed -- --reset`, se guardan en el scratchpad las respuestas (estado, encabezados relevantes y cuerpo) de todas las rutas GET y de un conjunto fijo de errores (400, 404 y 409 de cada recurso, y vista previa y aplicación de una carga con error). Al terminar se repite el mismo guion el mismo día y se comparan byte a byte. El guion no se versiona: es una herramienta de esta verificación.
2. **Tests existentes:** pasan todos, sin tocar aserciones, con una única excepción aprobada: en `leerArchivo.test.js`, dos `toMatchObject` comprobaban `status: 400` en el error del lector. El lector ahora está en infraestructura y lanza un `ErrorValidacion` sin estado HTTP, así que esa propiedad se reemplaza por `name: 'ErrorValidacion'`. El código y el mensaje se siguen comprobando, y el 400 lo cubren los tests HTTP de cargas. Un control con `git diff -U0 HEAD -- server/test client/test` debe mostrar solo líneas de `import`, `vi.mock` y la construcción del objeto bajo prueba, y ninguna línea con `expect(`.
3. **Tests nuevos:** dominio sin base de datos (entidad `Producto`, `validarFilasCarga`, fechas y cantidades) y los dos tests de arquitectura.
4. Build del cliente y revisión visual (captura) de las cuatro pantallas.

## Riesgos / Compromisos

- [Pasar de un `UPDATE` condicional a `SELECT ... FOR UPDATE` cambia cómo se serializa la concurrencia] → Las garantías son las mismas (bloqueo de fila más `CHECK`). Los tres tests de concurrencia existentes deben pasar sin cambios y se ejecutan varias veces.
- [Un mensaje de error cambia sin querer al moverlo] → Los mensajes se mueven copiándolos, no reescribiéndolos. Las respuestas de referencia comparan los cuerpos byte a byte.
- [Más archivos y más saltos para seguir una petición] → `docs/arquitectura.md` muestra el recorrido de una petición (registrar un movimiento) capa por capa.
- [La traducción de códigos de Postgres queda en el borde HTTP] → Es una red de seguridad por cadenas, sin importar `pg`. Queda documentada como excepción consciente.
- [Los tests unitarios de `validarCarga` cambian cómo construyen el objeto bajo prueba] → Pasan a usar el caso de uso equivalente con los repositorios reales contra `inventario_test`, sin cambiar sus aserciones.

## Plan de migración

Es un refactor interno, sin despliegue ni migraciones de base. Se trabaja en pasos que dejan todos los tests en verde al final de cada grupo de tareas. Para revertir basta con volver al commit anterior.
