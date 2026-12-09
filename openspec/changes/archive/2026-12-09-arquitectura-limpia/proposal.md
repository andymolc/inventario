# Propuesta

## Por qué

El backend mezcla en cada archivo de rutas la validación HTTP, las reglas del negocio y las consultas SQL. Por ejemplo, la regla "el stock nunca queda negativo" vive en un `UPDATE` condicional dentro de `routes/movimientos.js` y se repite en otra forma en `cargas/validar.js`. Esto hace difícil cambiar una regla sin tocar SQL, probar las reglas sin base de datos y sumar funcionalidades sin duplicar lógica. En el frontend, las pantallas están en una carpeta plana `pages/` y el cliente de la API es un solo archivo. Este cambio ordena el código en capas antes de que el sistema siga creciendo.

## Qué cambia

- **Backend en cuatro capas**, con dependencias que apuntan solo hacia el dominio:
  - `domain`: entidades y reglas del negocio, en JavaScript puro, sin Express, pg ni zod. Incluye el producto con su stock nunca negativo, la normalización y unicidad del SKU, las reglas de un movimiento, la validación de una carga masiva y los errores del dominio.
  - `application`: casos de uso (crear, consultar, editar y eliminar producto; registrar movimiento y consultar historial; previsualizar y aplicar carga masiva; consultar el dashboard; listar categorías) y los puertos (interfaces) que necesitan.
  - `infrastructure`: implementaciones de los puertos con PostgreSQL (repositorios, unidad de trabajo transaccional, consultas del dashboard), lectores de CSV y Excel, reloj del negocio, configuración, migraciones y seed.
  - `interfaces/http`: rutas, controladores, validación de entrada y traducción de errores a HTTP con Express.
  - Una raíz de composición que conecta las capas.
- **Frontend organizado por features** (`productos`, `movimientos`, `cargas`, `dashboard`), con una capa `api` separada (cliente HTTP más un módulo por recurso) y componentes compartidos aparte.
- **Una prueba automática de dependencias** que falla si el dominio o la aplicación importan Express, pg u otra librería de infraestructura, o si una feature del frontend llama a `fetch` fuera de la capa `api`.
- **Documentación** de las capas, sus reglas de dependencia y dónde va cada cosa en `docs/arquitectura.md`.
- **Sin cambios de comportamiento:** el contrato de la API (rutas, cuerpos, códigos de estado y mensajes de error), el esquema de la base de datos, las migraciones, la interfaz y los scripts `npm` quedan iguales.
- **Tests existentes:** deben pasar todos. Solo pueden cambiar las rutas de `import` y de `vi.mock`, y la forma de construir el objeto bajo prueba cuando un módulo se mueve. No se modifica ninguna aserción (`expect`), salvo la excepción aprobada en `leerArchivo.test.js` (ver design.md, decisión 10).
- **Fuera de alcance:** nuevas funcionalidades, cambios de librerías (salvo quitar las que queden sin uso), TypeScript, inyección de dependencias con contenedor externo y reorganizar los estilos CSS.

## Capacidades

### Capacidades nuevas
- Ninguna.

### Capacidades modificadas
- Ninguna. Es una reestructuración interna. Las specs `catalogo-productos`, `movimientos-stock`, `carga-masiva` y `dashboard-inventario` siguen describiendo exactamente el comportamiento del sistema. El cambio declara `skip_specs: true`.

## Impacto

- Se mueve casi todo el código de `server/src/` y `client/src/` a la nueva estructura. Los archivos de entrada se conservan: `server/src/index.js`, `server/src/app.js` (como raíz de composición que sigue exportando `createApp`), `client/src/main.jsx` y `client/src/App.jsx`.
- Se actualizan las rutas de `import` en los tests de módulos que se mueven y se agregan tests de dominio sin base de datos y la prueba de dependencias.
- Nuevo `docs/arquitectura.md`. El `README.md` lo enlaza.
- Sin cambios en la API, la base de datos, las dependencias de npm ni los scripts.
