import { config } from './infrastructure/config.js';
import { createApp } from './app.js';

const app = createApp();
app.listen(config.port, async () => {
  console.log(`API escuchando en http://localhost:${config.port}`);
  try {
    if (!(await app.locals.hayUsuarios())) {
      console.warn('Aviso: no hay usuarios. Crea el primer administrador con: npm run crear-admin');
    }
  } catch (error) {
    console.warn(`Aviso: no se pudo comprobar si hay usuarios (${error.code ?? error.message})`);
  }
});
