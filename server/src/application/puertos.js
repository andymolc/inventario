// Puertos de la capa de aplicación: lo que los casos de uso necesitan del exterior.
// La infraestructura los implementa (infrastructure/) y la raíz de composición
// (src/app.js) los conecta. Este archivo solo documenta los contratos.

/**
 * @typedef {object} Reloj
 * @property {() => string} hoy Fecha de hoy (YYYY-MM-DD) en la zona horaria del negocio.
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
 * @property {(datos:{sku:string,nombre:string,categoriaId:number}) => Promise<void>} crear
 * @property {(id:number, cambios:{nombre?:string,categoriaId?:number}) => Promise<void>} actualizar
 * @property {(id:number) => Promise<void>} eliminar
 * @property {(sku:string) => Promise<import('../domain/producto.js').Producto|null>} bloquearPorSku
 *   Solo dentro de una unidad de trabajo: bloquea el producto hasta el fin de la transacción.
 * @property {(claves:string[]) => Promise<Map<string,{id:number,sku:string,nombre:string,stock:number}>>} buscarPorSkus
 * @property {(claves:string[]) => Promise<Map<string,{id:number,sku:string,nombre:string,stock:number}>>} bloquearPorSkus
 * @property {(producto:import('../domain/producto.js').Producto) => Promise<void>} guardarStock
 * @property {(stocks:{id:number,stock:number}[]) => Promise<void>} guardarStocks
 */

/**
 * @typedef {object} RepositorioMovimientos
 * @property {(m:{productoId:number,tipo:string,cantidad:number,fecha:string}) => Promise<object>} insertar
 * @property {(c:{tipo:string,fecha:string,items:{productoId:number,cantidad:number}[]}) => Promise<object[]>} insertarVarios
 * @property {(productoId:number) => Promise<object[]>} historial
 * @property {(productoId:number) => Promise<boolean>} existeParaProducto
 */

/**
 * @typedef {object} ConsultasDashboard
 * @property {() => Promise<{id:number,nombre:string,unidades:number}[]>} unidadesPorCategoria
 * @property {(c:{hoy:string,dias:number}) => Promise<object[]>} rotacion
 * @property {(c:{hoy:string,dias:number}) => Promise<object[]>} estancados
 */

/**
 * @typedef {object} UnidadDeTrabajo
 * @property {<T>(fn:(repos:{productos:RepositorioProductos,movimientos:RepositorioMovimientos}) => Promise<T>) => Promise<T>} ejecutar
 *   Ejecuta fn en una transacción: todo o nada.
 */

/**
 * @typedef {object} LectorArchivos
 * @property {(buffer:Buffer, nombre:string) => Promise<{formato:string,filas:{fila:number,sku:string,cantidad:unknown}[]}>} leer
 *   Lanza ErrorValidacion si el archivo no se puede leer.
 */

/**
 * Valida la forma de una entrada (la implementa el borde, por ejemplo con zod)
 * y devuelve los datos normalizados, o lanza un error de validación.
 * @template T
 * @typedef {(entrada:unknown) => T} ValidadorEntrada
 */

export {};
