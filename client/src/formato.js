const numero = new Intl.NumberFormat('es-CO');

export const formatoNumero = (valor) => numero.format(valor);
