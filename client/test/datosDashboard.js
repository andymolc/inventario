export const categoriasDashboard = {
  categorias: [
    { id: 1, nombre: 'telas', unidades: 0 },
    { id: 2, nombre: 'camisas', unidades: 1284 },
    { id: 3, nombre: 'pantalones', unidades: 40 },
    { id: 4, nombre: 'zapatos', unidades: 3 },
    { id: 5, nombre: 'sombreros', unidades: 12 },
  ],
  total: 1339,
};

export const rotacion = (dias) => ({
  dias,
  hasta: '2026-12-08',
  productos: [
    { sku: 'CAM-001-M-BLA', nombre: 'Camisa Oxford M blanca', categoria: 'camisas', stock: 20, unidades: dias === 7 ? 9 : 40 },
    { sku: 'ZAP-001-40-NEG', nombre: 'Zapato 40 negro', categoria: 'zapatos', stock: 3, unidades: 25 },
  ],
});

export const reabastecer = {
  total: 2,
  productos: [
    { sku: 'PAN-REP-001', nombre: 'Pantalón de lino', categoria: 'pantalones', stock: 0, stockMinimo: 5, faltantes: 5 },
    { sku: 'SOM-REP-002', nombre: 'Sombrero de fieltro', categoria: 'sombreros', stock: 2, stockMinimo: 10, faltantes: 8 },
  ],
};

export const estancados = (dias) => ({
  dias,
  hasta: '2026-12-08',
  productos: [
    { sku: 'TEL-GAB-BEI', nombre: 'Gabardina', categoria: 'telas', stock: 20, ultimaSalida: null, dias: 80 },
    { sku: 'SOM-004-U-PAJ', nombre: 'Sombrero de paja', categoria: 'sombreros', stock: 8, ultimaSalida: '2026-09-24', dias: 75 },
  ],
});
