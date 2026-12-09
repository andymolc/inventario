import { useEffect, useState } from 'react';

const MENSAJE = 'Debe ser un número entero entre 1 y 365';

export function diasValidos(texto) {
  if (!/^\d+$/.test(String(texto).trim())) return null;
  const n = Number(texto);
  return n >= 1 && n <= 365 ? n : null;
}

// Campo de días: solo avisa a onCambio cuando el valor es válido (1 a 365).
export default function CampoDias({ id, etiqueta, valor, onCambio }) {
  const [texto, setTexto] = useState(String(valor));
  const [error, setError] = useState('');

  useEffect(() => {
    setTexto(String(valor));
  }, [valor]);

  function cambiar(e) {
    const nuevo = e.target.value;
    setTexto(nuevo);
    const n = diasValidos(nuevo);
    if (n === null) {
      setError(MENSAJE);
      return;
    }
    setError('');
    if (n !== valor) onCambio(n);
  }

  return (
    <div className="campo-dias">
      <label htmlFor={id}>{etiqueta}</label>
      <input
        id={id}
        type="number"
        min="1"
        max="365"
        step="1"
        inputMode="numeric"
        value={texto}
        onChange={cambiar}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <small id={`${id}-error`} className="error-campo">
          {error}
        </small>
      )}
    </div>
  );
}
