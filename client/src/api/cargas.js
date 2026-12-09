import { pedir } from './cliente.js';

export const vistaPreviaCarga = (formData) => pedir('/cargas/vista-previa', { metodo: 'POST', formulario: formData });
export const aplicarCarga = (datos) => pedir('/cargas/aplicar', { metodo: 'POST', cuerpo: datos });

export const URL_PLANTILLA = '/api/cargas/plantilla';
