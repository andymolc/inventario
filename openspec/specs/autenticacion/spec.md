# autenticacion Specification

## Purpose

Identifica a las personas que usan el sistema: cuentas con usuario y contraseña, inicio y cierre de sesión, duración de la sesión y creación de cuentas por consola.

## Requirements

### Requirement: Cuentas de usuario
El sistema SHALL guardar cuentas con nombre de usuario, contraseña y rol (`admin` u `operador`). El nombre de usuario SHALL ser único sin distinguir mayúsculas. La contraseña SHALL guardarse solo como hash argon2id, nunca en texto plano ni de forma reversible.

#### Scenario: Contraseña no recuperable
- **GIVEN** se creó la cuenta "ana" con una contraseña
- **WHEN** se consulta la cuenta en la base de datos
- **THEN** se ve un hash argon2id y no la contraseña

#### Scenario: Usuario duplicado
- **GIVEN** existe la cuenta "ana"
- **WHEN** se intenta crear la cuenta "ANA"
- **THEN** la creación se rechaza porque el usuario ya existe

### Requirement: Inicio de sesión
El sistema SHALL iniciar sesión con usuario y contraseña correctos y devolver el nombre, el rol y los permisos del usuario. Ante un usuario inexistente o una contraseña incorrecta, SHALL responder 401 con el mismo mensaje, "Usuario o contraseña incorrectos", sin revelar cuál de los dos falló.

#### Scenario: Login correcto
- **GIVEN** existe la cuenta "ana" con rol operador
- **WHEN** inicia sesión con su contraseña
- **THEN** recibe una sesión y los datos `{ nombre: "ana", rol: "operador", permisos }`

#### Scenario: Credenciales incorrectas
- **WHEN** alguien inicia sesión con una contraseña incorrecta, o con un usuario que no existe
- **THEN** recibe 401 con código `CREDENCIALES_INVALIDAS` y el mensaje "Usuario o contraseña incorrectos" en ambos casos

### Requirement: Cookie de sesión
La sesión SHALL viajar en una cookie `httpOnly` y `SameSite=Strict`, que SHALL ser `Secure` cuando la aplicación corre en producción. El valor de la cookie SHALL ser un token aleatorio. El servidor SHALL guardar solo un hash del token.

#### Scenario: Atributos de la cookie
- **WHEN** un usuario inicia sesión
- **THEN** la respuesta fija una cookie con `HttpOnly`, `SameSite=Strict` y una duración de 8 horas

### Requirement: Expiración de la sesión
Una sesión SHALL vencer 8 horas después del inicio de sesión, aunque se esté usando. Una sesión vencida SHALL tratarse como inexistente.

#### Scenario: Sesión vencida
- **GIVEN** un usuario inició sesión hace 8 horas y 1 minuto
- **WHEN** hace una petición a la API
- **THEN** recibe 401 y debe volver a iniciar sesión

#### Scenario: Sesión vigente
- **GIVEN** un usuario inició sesión hace 7 horas y 59 minutos
- **WHEN** hace una petición a la API
- **THEN** la petición se atiende normalmente

### Requirement: Sesión actual
El sistema SHALL permitir consultar la sesión actual y devolver el nombre, el rol y los permisos del usuario conectado, o 401 si no hay sesión válida.

#### Scenario: Consultar la sesión
- **GIVEN** "ana" tiene una sesión vigente
- **WHEN** consulta la sesión actual
- **THEN** recibe `{ nombre: "ana", rol: "operador", permisos }`

### Requirement: Cierre de sesión
Cerrar sesión SHALL invalidar la sesión en el servidor y borrar la cookie. Desde ese momento, el token anterior SHALL dejar de servir aunque alguien lo haya copiado.

#### Scenario: Token reutilizado después de cerrar sesión
- **GIVEN** "ana" cerró sesión
- **WHEN** alguien envía su cookie anterior
- **THEN** recibe 401

### Requirement: Límite de intentos de login
El sistema SHALL rechazar los intentos de login de un mismo usuario desde una misma IP después de 5 fallos en 15 minutos. Los rechazos SHALL responder 429 con código `DEMASIADOS_INTENTOS` y la cabecera `Retry-After`. Los inicios de sesión correctos SHALL no contar como fallos.

#### Scenario: Sexto intento fallido
- **GIVEN** hubo 5 intentos fallidos para "ana" desde la misma IP en los últimos 15 minutos
- **WHEN** llega un sexto intento, aunque la contraseña sea correcta
- **THEN** el sistema responde 429 `DEMASIADOS_INTENTOS` sin comprobar la contraseña

#### Scenario: Otro usuario no queda bloqueado
- **GIVEN** "ana" alcanzó el límite desde una IP
- **WHEN** "luis" inicia sesión correctamente desde la misma IP
- **THEN** el login de "luis" funciona

### Requirement: Creación de cuentas por consola
El sistema SHALL ofrecer `npm run crear-admin`, que crea una cuenta admin, y `npm run crear-usuario`, que pide además el rol. Ambos SHALL pedir el usuario y la contraseña por consola, sin mostrar la contraseña y pidiéndola dos veces. El código SHALL no contener usuarios ni contraseñas predeterminados. La contraseña SHALL tener al menos 10 caracteres y no ser igual al nombre de usuario.

#### Scenario: Crear el primer administrador
- **WHEN** se ejecuta `npm run crear-admin` y se ingresan "admin" y una contraseña válida dos veces
- **THEN** se crea la cuenta "admin" con rol admin y el comando lo confirma sin mostrar la contraseña

#### Scenario: Contraseña débil o sin confirmar
- **WHEN** se ingresa una contraseña de menos de 10 caracteres, igual al usuario o que no coincide con la confirmación
- **THEN** el comando explica el motivo y no crea la cuenta

#### Scenario: Usuario ya existente
- **WHEN** se ejecuta `npm run crear-usuario` con un nombre que ya existe
- **THEN** el comando informa que el usuario ya existe y no modifica la cuenta existente

### Requirement: Pantalla de inicio de sesión
Sin sesión, la interfaz SHALL mostrar la pantalla de login en cualquier ruta, sin navegación. Tras iniciar sesión, SHALL llevar al usuario a la ruta que había pedido. Si la sesión vence mientras se usa la aplicación, SHALL volver al login con un aviso de sesión vencida.

#### Scenario: Entrar desde un enlace
- **GIVEN** no hay sesión
- **WHEN** el usuario abre `/movimientos`, ve el login e ingresa credenciales correctas
- **THEN** llega a `/movimientos`

#### Scenario: Error de credenciales en pantalla
- **WHEN** el usuario ingresa una contraseña incorrecta
- **THEN** la pantalla muestra "Usuario o contraseña incorrectos" y conserva el usuario escrito

#### Scenario: Sesión vencida durante el uso
- **GIVEN** la sesión del usuario venció
- **WHEN** la interfaz recibe un 401 de la API
- **THEN** muestra el login con el aviso "Tu sesión venció. Vuelve a iniciar sesión."
