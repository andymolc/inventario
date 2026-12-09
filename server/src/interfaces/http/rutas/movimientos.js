import { Router } from 'express';

export function rutasMovimientos({ movimientos }, esquemas) {
  const router = Router();
  router.post('/', async (req, res) => {
    const datos = esquemas.movimiento.parse(req.body ?? {});
    // El autor sale de la sesión, nunca del cuerpo.
    res.status(201).json(await movimientos.registrarMovimiento(datos, { usuarioId: req.usuario.id }));
  });
  return router;
}
