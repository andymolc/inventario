import { Router } from 'express';

export function rutasCategorias({ catalogo }) {
  const router = Router();
  router.get('/', async (req, res) => {
    res.json(await catalogo.listarCategorias());
  });
  return router;
}
