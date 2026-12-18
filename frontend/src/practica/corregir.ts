/** Corrige lo que escribe quien practica: acepta las formas en que se escribe a mano, sin dar por buena otra cosa. */
import { parsearDireccion } from '../dominio/ipv4.ts'
import type { SubredAsignada } from '../dominio/vlsm.ts'

export interface Respuesta {
  red: string
  primer: string
  ultimo: string
  broadcast: string
}

export type Nota = Record<keyof Respuesta, 'bien' | 'mal' | 'vacio'>

export const RESPUESTA_VACIA: Respuesta = { red: '', primer: '', ultimo: '', broadcast: '' }

export function corregir(subred: SubredAsignada, respuesta: Respuesta): Nota {
  return {
    red: calificar(respuesta.red, (texto) => esLaRed(subred, texto)),
    primer: calificar(respuesta.primer, (texto) => esLaDireccion(subred.primer_host, texto)),
    ultimo: calificar(respuesta.ultimo, (texto) => esLaDireccion(subred.ultimo_host, texto)),
    broadcast: calificar(respuesta.broadcast, (texto) => esLaDireccion(subred.broadcast, texto)),
  }
}

function calificar(texto: string, esCorrecta: (limpio: string) => boolean): 'bien' | 'mal' | 'vacio' {
  const limpio = texto.trim()
  if (limpio === '') return 'vacio'
  return esCorrecta(limpio) ? 'bien' : 'mal'
}

function esLaDireccion(esperada: string, texto: string): boolean {
  const escrita = parsearDireccion(texto)
  return escrita !== null && escrita === parsearDireccion(esperada)
}

/**
 * 'red/prefijo', 'red/máscara' o 'red máscara', con espacios de más. La dirección tiene que ser la de red, sin bits
 * de host, y la máscara la de la subred: una wildcard no cuenta, aunque diga lo mismo al revés.
 */
function esLaRed(subred: SubredAsignada, texto: string): boolean {
  const partes = texto.split(/\s*\/\s*|\s+/)
  if (partes.length !== 2) return false
  const [direccion, mascara] = partes
  return esLaDireccion(subred.red, direccion) && (mascara === String(subred.prefijo) || mascara === subred.mascara)
}
