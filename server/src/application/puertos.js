// Puertos de la capa de aplicación: lo que los casos de uso necesitan del exterior.
// La infraestructura los implementa (infrastructure/) y la raíz de composición
// (src/app.js) los conecta. Este archivo solo documenta los contratos.

/**
 * @typedef {object} Reloj
 * @property {() => string} hoy Fecha de hoy (YYYY-MM-DD) en la zona horaria del negocio.
 * @property {() => Date} ahora Instante actual (vencimiento de sesiones).
 */

/**
 * @typedef {object} RepositorioCategorias
 * @property {() => Promise<{id:number,nombre:string}[]>} listar
 * @property {(id:number) => Promise<boolean>} existe
 */

/**
 * @typedef {object} RepositorioProductos
 * @property {(filtro?:{categoriaId?:number}) => Promise<import('../domain/producto.js').Producto[]>} listar
 * @property {(sku:string) => Promise<import('../domain/producto.js').Producto|null>} buscarPorSku
 * @property {(sku:string) => Promise<boolean>} existeSku Sin distinguir mayúsculas.
 * @property {(datos:{sku:string,nombre:string,categoriaId:number,stockMinimo?:number|null}) => Promise<void>} crear
 * @property {(id:number, cambios:{nombre?:string,categoriaId?:number,stockMinimo?:number|null}) => Promise<void>} actualizar
 *   Solo cambia los campos definidos; stockMinimo null quita el mínimo.
 * @property {(id:number) => Promise<void>} eliminar
 * @property {(sku:string) => Promise<import('../domain/producto.js').Producto|null>} bloquearPorSku
 *   Solo dentro de una unidad de trabajo: bloquea el producto hasta el fin de la transacción.
 * @property {(claves:string[]) => Promise<Map<string,{id:number,sku:string,nombre:string,stock:number,stockMinimo:number|null}>>} buscarPorSkus
 * @property {(claves:string[]) => Promise<Map<string,{id:number,sku:string,nombre:string,stock:number,stockMinimo:number|null}>>} bloquearPorSkus
 * @property {(producto:import('../domain/producto.js').Producto) => Promise<void>} guardarStock
 * @property {(stocks:{id:number,stock:number}[]) => Promise<void>} guardarStocks
 * @property {(minimos:{id:number,stockMinimo:number}[]) => Promise<void>} guardarMinimos  No cambia el stock.
 */

/**
 * @typedef {object} RepositorioMovimientos
 * @property {(m:{productoId:number,tipo:string,cantidad:number,fecha:string,usuarioId?:number|null}) => Promise<object>} insertar
 *   Devuelve el movimiento con `usuario` (nombre del autor o null).
 * @property {(c:{tipo:string,fecha:string,usuarioId?:number|null,items:{productoId:number,cantidad:number}[]}) => Promise<object[]>} insertarVarios
 * @property {(productoId:number) => Promise<object[]>} historial  Incluye `usuario` (nombre o null).
 * @property {(productoId:number) => Promise<boolean>} existeParaProducto
 */

/**
 * @typedef {object} ConsultasDashboard
 * @property {() => Promise<{id:number,nombre:string,unidades:number}[]>} unidadesPorCategoria
 * @property {(c:{hoy:string,dias:number}) => Promise<object[]>} rotacion
 * @property {(c:{hoy:string,dias:number}) => Promise<object[]>} estancados
 * @property {() => Promise<{sku:string,nombre:string,categoria:string,stock:number,stockMinimo:number}[]>} reabastecer
 *   Productos con stock en o por debajo de su mínimo, sin orden garantizado.
 */

/**
 * @typedef {object} UnidadDeTrabajo
 * @property {<T>(fn:(repos:{productos:RepositorioProductos,movimientos:RepositorioMovimientos}) => Promise<T>) => Promise<T>} ejecutar
 *   Ejecuta fn en una transacción: todo o nada.
 */

/**
 * @typedef {object} LectorArchivos
 * @property {(buffer:Buffer, nombre:string) => Promise<{formato:string,filas:{fila:number,sku:string,cantidad:unknown,stockMinimo?:unknown}[]}>} leer
 *   stockMinimo solo aparece si el archivo tiene esa columna ('' si la celda está vacía).
 *   Lanza ErrorValidacion si el archivo no se puede leer.
 */

/**
 * Valida la forma de una entrada (la implementa el borde, por ejemplo con zod)
 * y devuelve los datos normalizados, o lanza un error de validación.
 * @template T
 * @typedef {(entrada:unknown) => T} ValidadorEntrada
 */

/**
 * @typedef {object} RepositorioUsuarios
 * @property {(nombre:string) => Promise<{id:number,nombre:string,rol:string,hash:string}|null>} buscarPorNombre
 *   Sin distinguir mayúsculas.
 * @property {(u:{nombre:string,hash:string,rol:string}) => Promise<{id:number,nombre:string,rol:string}>} crear
 * @property {() => Promise<number>} contar
 */

/**
 * @typedef {object} RepositorioSesiones
 * @property {(s:{tokenHash:string,usuarioId:number,creadaEn:Date,expiraEn:Date}) => Promise<void>} crear
 * @property {(tokenHash:string, ahora:Date) => Promise<{id:number,nombre:string,rol:string,expiraEn:Date}|null>} buscarVigente
 *   Sesión no vencida y su usuario (id del usuario).
 * @property {(tokenHash:string) => Promise<void>} borrar
 * @property {(ahora:Date) => Promise<number>} borrarVencidas
 */

/**
 * @typedef {object} Hasher
 * @property {(texto:string) => Promise<string>} hash
 * @property {(hash:string, texto:string) => Promise<boolean>} verificar  Nunca lanza por una contraseña incorrecta.
 */

/**
 * @typedef {object} GeneradorTokens
 * @property {() => string} nuevo  Token aleatorio para la cookie.
 * @property {(token:string) => string} huella  Lo que se guarda en la base en lugar del token.
 */

export {};
