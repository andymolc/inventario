import { Router } from 'express';

export function rutasDashboard({ dashboard }, esquemas) {
  const router = Router();

  router.get('/categorias', async (req, res) => {
    res.json(await dashboard.unidadesPorCategoria());
  });

  router.get('/rotacion', async (req, res) => {
    const { dias } = esquemas.rotacion.parse(req.query);
    res.json(await dashboard.altaRotacion(dias));
  });

  router.get('/estancados', async (req, res) => {
    const { dias } = esquemas.estancados.parse(req.query);
    res.json(await dashboard.estancados(dias));
  });

  router.get('/reabastecer', async (req, res) => {
    res.json(await dashboard.porReabastecer());
  });

  return router;
}
