import { Router } from 'express';
import multer from 'multer';
import { MAX_BYTES } from '../../../domain/carga.js';
import { validacion } from '../../../domain/errores.js';

// Un archivo de hasta 2 MB y pocos campos de texto cortos (tipo y fecha).
const subida = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 5, fieldSize: 1024, parts: 7 },
});

export function rutasCargas({ cargas }, esquemas) {
  const router = Router();

  router.get('/plantilla', (req, res) => {
    const { nombre, contenido } = cargas.plantilla();
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="${nombre}"`);
    res.send(contenido);
  });

  router.post('/vista-previa', subida.single('archivo'), async (req, res) => {
    if (!req.file) throw validacion('Falta el archivo', [{ campo: 'archivo', mensaje: 'Elige un archivo CSV o Excel' }]);
    const { tipo, fecha } = esquemas.vistaPrevia.parse(req.body ?? {});
    const archivo = { buffer: req.file.buffer, nombre: req.file.originalname };
    res.json(await cargas.previsualizar({ tipo, fecha, archivo }));
  });

  router.post('/aplicar', async (req, res) => {
    const datos = esquemas.aplicarCarga.parse(req.body ?? {});
    res.status(201).json(await cargas.aplicar(datos, { usuarioId: req.usuario.id }));
  });

  return router;
}
