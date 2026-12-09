import { Router } from 'express';
import { query } from '../db.js';

export const categoriasRouter = Router();

categoriasRouter.get('/', async (req, res) => {
  const { rows } = await query('SELECT id, nombre FROM categorias ORDER BY id');
  res.json(rows);
});
