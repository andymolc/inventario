// Mensaje de error o de confirmación.
export default function Aviso({ tipo = 'error', children }) {
  if (!children) return null;
  return (
    <p className={`aviso aviso-${tipo}`} role={tipo === 'error' ? 'alert' : 'status'}>
      {children}
    </p>
  );
}
