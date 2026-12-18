import { ErrorDeDominio, type Fallo } from '../dominio/errores.ts'

/** Ejecuta la acción y devuelve el motivo del rechazo; si no falla, la prueba se cae. */
export function falloDe(accion: () => unknown): Fallo {
  try {
    accion()
  } catch (e) {
    if (e instanceof ErrorDeDominio) return e.fallo
    throw e
  }
  throw new Error('Se esperaba un rechazo y no lo hubo.')
}
