import { pedir, sku } from './cliente.js';

export const productos = (categoriaId) => pedir(categoriaId ? `/productos?categoriaId=${categoriaId}` : '/productos');
export const producto = (valor) => pedir(`/productos/${sku(valor)}`);
export const crearProducto = (datos) => pedir('/productos', { metodo: 'POST', cuerpo: datos });
export const editarProducto = (valor, datos) => pedir(`/productos/${sku(valor)}`, { metodo: 'PATCH', cuerpo: datos });
export const eliminarProducto = (valor) => pedir(`/productos/${sku(valor)}`, { metodo: 'DELETE' });
