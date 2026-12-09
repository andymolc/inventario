import { useState } from 'react';
import { api } from '../../api/index.js';
import Aviso from '../../compartido/Aviso.jsx';
import Campo from '../../compartido/Campo.jsx';

// Formulario de inicio de sesión. Ante un error conserva el usuario escrito.
export default function Login({ aviso, errorInicial = null, alEntrar }) {
  const [usuario, setUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState(errorInicial);
  const [enviando, setEnviando] = useState(false);

  async function entrar(evento) {
    evento.preventDefault();
    if (!usuario.trim() || !contrasena) {
      setError('Indica usuario y contraseña');
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const respuesta = await api.iniciarSesion(usuario, contrasena);
      alEntrar(respuesta.usuario);
    } catch (e) {
      setError(e.message);
      setContrasena('');
      setEnviando(false);
    }
  }

  return (
    <section className="login">
      <h2>Iniciar sesión</h2>
      {aviso && !error && <Aviso tipo="info">{aviso}</Aviso>}
      <Aviso>{error}</Aviso>
      <form className="formulario" onSubmit={entrar} noValidate aria-label="Iniciar sesión">
        <Campo id="login-usuario" etiqueta="Usuario">
          <input
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
          />
        </Campo>
        <Campo id="login-contrasena" etiqueta="Contraseña">
          <input
            type="password"
            autoComplete="current-password"
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
          />
        </Campo>
        <div className="botones">
          <button type="submit" disabled={enviando}>
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
        </div>
      </form>
    </section>
  );
}
