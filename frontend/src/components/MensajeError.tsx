export function MensajeError({ id, texto }: { id?: string; texto: string }) {
  return (
    <p id={id} className="error" role="alert">
      {texto}
    </p>
  )
}
