import type { ErrorDeApi } from '../api/vlsm'

export function MensajeError({ error }: { error: ErrorDeApi }) {
  return (
    <div className="tarjeta error" role="alert">
      <p className="error-titulo">{error.message}</p>
      {error.detalles.length > 0 && (
        <ul>
          {error.detalles.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
