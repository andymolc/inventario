import { pedir } from './cliente.js';

export const dashboardCategorias = () => pedir('/dashboard/categorias');
export const dashboardRotacion = (dias) => pedir(`/dashboard/rotacion?dias=${dias}`);
export const dashboardEstancados = (dias) => pedir(`/dashboard/estancados?dias=${dias}`);
