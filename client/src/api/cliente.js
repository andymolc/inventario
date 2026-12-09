// Cliente HTTP de la API REST del inventario: único lugar que usa fetch.

export class ErrorApi extends Error {
  constructor(status, codigo, mensaje, detalles) {
    super(mensaje);
    this.name = 'ErrorApi';
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

// Un único suscriptor que se entera de que la sesión no es válida (401). Lo registra
// la feature de sesión para volver al login; la capa api no conoce React.
let alSinSesion = null;
export function alNoAutenticado(fn) {
  alSinSesion = fn;
  return () => {
    if (alSinSesion === fn) alSinSesion = null;
  };
}

// La cookie de sesión viaja sola: misma origen (proxy de Vite) y fetch usa
// credentials 'same-origin' por defecto.
// avisarSinSesion: false en el login, donde un 401 significa credenciales incorrectas.
export async function pedir(ruta, { metodo = 'GET', cuerpo, formulario, avisarSinSesion = true } = {}) {
  let res;
  try {
    // Con FormData no se fija Content-Type: el navegador agrega el boundary.
    res = await fetch(`/api${ruta}`, {
      method: metodo,
      headers: cuerpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: formulario ?? (cuerpo === undefined ? undefined : JSON.stringify(cuerpo)),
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
    if (res.status === 401 && avisarSinSesion) alSinSesion?.();
    throw new ErrorApi(res.status, error?.codigo ?? 'ERROR', error?.mensaje ?? `Error ${res.status}`, error?.detalles);
  }
  return datos;
}

// Codifica un SKU para usarlo en una ruta.
export const sku = (valor) => encodeURIComponent(valor);
