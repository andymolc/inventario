// Cliente de la API REST del inventario.

export class ErrorApi extends Error {
  constructor(status, codigo, mensaje, detalles) {
    super(mensaje);
    this.name = 'ErrorApi';
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

async function pedir(ruta, { metodo = 'GET', cuerpo } = {}) {
  let res;
  try {
    res = await fetch(`/api${ruta}`, {
      method: metodo,
      headers: cuerpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorApi(0, 'SIN_CONEXION', 'No se pudo conectar con el servidor');
  }

  if (res.status === 204) return null;
  let datos = null;
  try {
    datos = await res.json();
  } catch {
    datos = null;
  }
  if (!res.ok) {
    const error = datos?.error;
    throw new ErrorApi(res.status, error?.codigo ?? 'ERROR', error?.mensaje ?? `Error ${res.status}`, error?.detalles);
  }
  return datos;
}

const sku = (valor) => encodeURIComponent(valor);

export const api = {
  categorias: () => pedir('/categorias'),
  productos: (categoriaId) => pedir(categoriaId ? `/productos?categoriaId=${categoriaId}` : '/productos'),
  producto: (valor) => pedir(`/productos/${sku(valor)}`),
  crearProducto: (datos) => pedir('/productos', { metodo: 'POST', cuerpo: datos }),
  editarProducto: (valor, datos) => pedir(`/productos/${sku(valor)}`, { metodo: 'PATCH', cuerpo: datos }),
  eliminarProducto: (valor) => pedir(`/productos/${sku(valor)}`, { metodo: 'DELETE' }),
  movimientos: (valor) => pedir(`/productos/${sku(valor)}/movimientos`),
  registrarMovimiento: (datos) => pedir('/movimientos', { metodo: 'POST', cuerpo: datos }),
};
