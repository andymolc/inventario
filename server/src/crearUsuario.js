// Uso: npm run crear-admin       (crea una cuenta admin)
//      npm run crear-usuario     (pide también el rol: admin u operador)
// Pide usuario y contraseña por consola. La contraseña no se muestra al escribirla
// y se pide dos veces. No hay usuarios ni contraseñas por defecto en el código.
import { createInterface } from 'node:readline';
import { crearCasosAutenticacion } from './application/autenticacion.js';
import { ErrorDominio } from './domain/errores.js';
import { ROLES } from './domain/permisos.js';
import { config } from './infrastructure/config.js';
import { pool } from './infrastructure/db/pool.js';
import { crearRepositorios } from './infrastructure/repositorios/index.js';
import { hasherArgon2 } from './infrastructure/seguridad/hasherArgon2.js';
import { tokens } from './infrastructure/seguridad/tokens.js';

const args = process.argv.slice(2);
const i = args.indexOf('--rol');
const rolFijo = i === -1 ? undefined : args[i + 1];
const base = new URL(config.databaseUrl).pathname.slice(1);

const tty = Boolean(process.stdin.isTTY);
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: tty });
// Con TTY, silencia el eco mientras se escribe una contraseña.
let silencio = false;
const escribir = rl._writeToOutput?.bind(rl);
if (tty && escribir) {
  rl._writeToOutput = (texto) => {
    if (!silencio) escribir(texto);
  };
}
// Lee línea a línea (también funciona con la entrada por tubería).
const lineas = rl[Symbol.asyncIterator]();

async function preguntar(texto, { oculta = false } = {}) {
  process.stdout.write(texto);
  silencio = oculta;
  const { value, done } = await lineas.next();
  silencio = false;
  if (oculta) process.stdout.write('\n');
  if (done) throw new Error('Entrada cancelada');
  return value;
}

try {
  console.log(`Crear ${rolFijo === 'admin' ? 'un administrador' : 'un usuario'} en la base "${base}".`);
  const nombre = await preguntar('Usuario: ');
  const rol = rolFijo ?? (await preguntar(`Rol (${ROLES.join(' u ')}): `)).trim().toLowerCase();
  const contrasena = await preguntar('Contraseña (mínimo 10 caracteres): ', { oculta: true });
  const confirmacion = await preguntar('Repite la contraseña: ', { oculta: true });
  if (contrasena !== confirmacion) throw new ErrorDominio('VALIDACION', 'Las contraseñas no coinciden');

  const repos = crearRepositorios(pool);
  const casos = crearCasosAutenticacion({ ...repos, hasher: hasherArgon2, tokens, reloj: { ahora: () => new Date() } });
  const creado = await casos.crearUsuario({ nombre, contrasena, rol });
  console.log(`Listo: usuario "${creado.nombre}" creado con rol ${creado.rol}.`);
} catch (error) {
  console.error(error instanceof ErrorDominio || error.message === 'Entrada cancelada' ? error.message : `Error: ${error.message}`);
  process.exitCode = 1;
} finally {
  rl.close();
  await pool.end();
}
