import { useCallback, useEffect, useMemo, useState } from 'react';
import { alNoAutenticado, api } from '../../api/index.js';
import Layout from '../../compartido/Layout.jsx';
import { SesionContexto } from '../../compartido/sesion.js';
import Login from './Login.jsx';

export const AVISO_VENCIDA = 'Tu sesión venció. Vuelve a iniciar sesión.';

// Consulta la sesión al iniciar. Sin sesión muestra el login en la misma URL, así que
// al entrar el usuario queda en la página que había pedido. Si la API responde 401
// durante el uso (sesión vencida o cerrada), vuelve al login con un aviso.
export default function ProveedorSesion({ children }) {
  const [estado, setEstado] = useState({ cargando: true, usuario: null, aviso: null, error: null });

  useEffect(() => {
    let vigente = true;
    api.sesionActual().then(
      ({ usuario }) => vigente && setEstado({ cargando: false, usuario, aviso: null, error: null }),
      (e) => vigente && setEstado({ cargando: false, usuario: null, aviso: null, error: e.status === 401 ? null : e.message }),
    );
    return () => {
      vigente = false;
    };
  }, []);

  useEffect(
    () =>
      alNoAutenticado(() => {
        setEstado((actual) => (actual.usuario ? { cargando: false, usuario: null, aviso: AVISO_VENCIDA, error: null } : actual));
      }),
    [],
  );

  const cerrarSesion = useCallback(async () => {
    try {
      await api.cerrarSesion();
    } catch {
      // Si la sesión ya no existía, el resultado es el mismo: sin sesión.
    }
    setEstado({ cargando: false, usuario: null, aviso: null, error: null });
  }, []);

  const valor = useMemo(
    () => ({
      usuario: estado.usuario,
      puede: (permiso) => Boolean(estado.usuario?.permisos?.includes(permiso)),
      cerrarSesion,
    }),
    [estado.usuario, cerrarSesion],
  );

  if (estado.cargando) {
    return (
      <Layout sinNavegacion>
        <p>Cargando…</p>
      </Layout>
    );
  }

  if (!estado.usuario) {
    return (
      <Layout sinNavegacion>
        <Login
          aviso={estado.aviso}
          errorInicial={estado.error}
          alEntrar={(usuario) => setEstado({ cargando: false, usuario, aviso: null, error: null })}
        />
      </Layout>
    );
  }

  return <SesionContexto.Provider value={valor}>{children}</SesionContexto.Provider>;
}
