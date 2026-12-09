import { config } from './infrastructure/config.js';
import { createApp } from './app.js';

const app = createApp();
app.listen(config.port, () => {
  console.log(`API escuchando en http://localhost:${config.port}`);
});
