# seguridad-api Specification

## Purpose

Reúne las medidas mínimas de seguridad de la API: cabeceras HTTP seguras, límites de tamaño de peticiones y subidas, y respuestas de error sin detalles internos.

## Requirements

### Requirement: Cabeceras de seguridad
Todas las respuestas de la API SHALL incluir cabeceras de seguridad estándar: `X-Content-Type-Options: nosniff`, `X-Frame-Options` o `frame-ancestors`, `Referrer-Policy` y `Content-Security-Policy`. SHALL no incluir `X-Powered-By`.

#### Scenario: Cabeceras en una respuesta
- **WHEN** se hace cualquier petición a la API, incluso una rechazada con 401
- **THEN** la respuesta incluye `X-Content-Type-Options: nosniff` y no incluye `X-Powered-By`

### Requirement: Límites de tamaño de las peticiones
El cuerpo JSON de una petición SHALL limitarse a 100 KB, salvo la aplicación de una carga masiva, que admite hasta 5 MB. Un cuerpo mayor SHALL responder 413 con código `DEMASIADO_GRANDE`. Las subidas de archivos SHALL admitir un solo archivo de hasta 2 MB y campos de texto de hasta 1 KB.

#### Scenario: Cuerpo JSON demasiado grande
- **GIVEN** un admin con sesión
- **WHEN** envía a `POST /api/productos` un JSON de 200 KB
- **THEN** recibe 413 `DEMASIADO_GRANDE`

#### Scenario: Carga masiva grande permitida
- **GIVEN** un admin con sesión
- **WHEN** aplica una carga masiva de 5000 filas
- **THEN** la petición se acepta

#### Scenario: Archivo demasiado grande
- **GIVEN** un admin con sesión
- **WHEN** sube a la vista previa un archivo de más de 2 MB
- **THEN** recibe 400 `ARCHIVO_DEMASIADO_GRANDE`

### Requirement: Errores sin detalles internos
Las respuestas de error SHALL usar el formato `{ error: { codigo, mensaje, detalles? } }` y SHALL no incluir trazas de pila, sentencias SQL, nombres de tablas o restricciones, ni mensajes de librerías. Un error inesperado SHALL responder 500 con el código `ERROR_INTERNO` y el mensaje "Error interno del servidor", y el detalle SHALL quedar solo en el registro del servidor.

#### Scenario: Error inesperado
- **GIVEN** la base de datos falla durante una consulta
- **WHEN** un usuario con sesión hace la petición
- **THEN** recibe 500 `ERROR_INTERNO` "Error interno del servidor", sin el mensaje de PostgreSQL

#### Scenario: Conflicto traducido
- **WHEN** una restricción de la base rechaza una operación
- **THEN** la respuesta trae un código y un mensaje del negocio, sin el nombre de la restricción
