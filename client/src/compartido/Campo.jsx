// Campo de formulario con etiqueta, texto de ayuda y mensaje de error
// asociados al control mediante aria-describedby.
import { Children, cloneElement, isValidElement } from 'react';

export default function Campo({ id, etiqueta, ayuda, error, children }) {
  const descripciones = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  const control = Children.only(children);
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      {isValidElement(control) &&
        cloneElement(control, { id, 'aria-describedby': descripciones, 'aria-invalid': Boolean(error) })}
      {ayuda && <small id={`${id}-ayuda`}>{ayuda}</small>}
      {error && (
        <small id={`${id}-error`} className="error-campo">
          {error}
        </small>
      )}
    </div>
  );
}
