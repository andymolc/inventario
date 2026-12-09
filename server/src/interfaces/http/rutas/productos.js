import { Router } from 'express';

export function rutasProductos({ catalogo }, esquemas) {
  const router = Router();

  router.get('/', async (req, res) => {
    const filtro = req.query.categoriaId;
    const categoriaId = filtro === undefined || filtro === '' ? undefined : esquemas.categoriaId.parse(filtro);
    res.json(await catalogo.listarProductos({ categoriaId }));
  });

  router.get('/:sku', async (req, res) => {
    res.json(await catalogo.obtenerProducto(req.params.sku));
  });

  router.get('/:sku/movimientos', async (req, res) => {
    res.json(await catalogo.historial(req.params.sku));
  });

  router.post('/', async (req, res) => {
    const producto = await catalogo.crearProducto(req.body ?? {}, (cuerpo) => esquemas.alta.parse(cuerpo));
    res.status(201).json(producto);
  });

  router.patch('/:sku', async (req, res) => {
    res.json(await catalogo.editarProducto(req.params.sku, req.body ?? {}, (cuerpo) => esquemas.edicion.parse(cuerpo)));
  });

  router.delete('/:sku', async (req, res) => {
    await catalogo.eliminarProducto(req.params.sku);
    res.status(204).end();
  });

  return router;
}
