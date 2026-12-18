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

/** Por qué está mal un dato, cuando se sabe: dice qué revisar sin dar la respuesta. */
export type Pista =
  | 'sinMascara'
  | 'wildcard'
  | 'mascara'
  | 'direccion'
  | 'formatoRed'
  | 'formato'
  | 'esLaRed'
  | 'esElBroadcast'
  | 'esUnHost'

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

/** La pista de un dato mal escrito. null si está bien, vacío o mal sin un error típico que nombrar. */
export function pista(subred: SubredAsignada, campo: keyof Respuesta, texto: string): Pista | null {
  const limpio = texto.trim()
  if (limpio === '' || corregir(subred, { ...RESPUESTA_VACIA, [campo]: limpio })[campo] === 'bien') return null
  return campo === 'red' ? pistaDeLaRed(subred, limpio) : pistaDeLaDireccion(subred, campo, limpio)
}

function pistaDeLaRed(subred: SubredAsignada, texto: string): Pista | null {
  const partes = texto.split(/\s*\/\s*|\s+/)
  const direccion = parsearDireccion(partes[0])
  if (partes.length > 2 || direccion === null) return 'formatoRed'
  if (partes.length === 1) return 'sinMascara'
  const mascara = partes[1]
  const laRed = direccion === parsearDireccion(subred.red)
  const laMascara = mascara === String(subred.prefijo) || mascara === subred.mascara
  if (!laRed) return laMascara ? 'direccion' : null
  return parsearDireccion(mascara) === wildcardDe(subred.mascara) ? 'wildcard' : 'mascara'
}

function pistaDeLaDireccion(subred: SubredAsignada, campo: keyof Respuesta, texto: string): Pista | null {
  const direccion = parsearDireccion(texto)
  if (direccion === null) return 'formato'
  if (direccion === parsearDireccion(subred.red)) return 'esLaRed'
  if (direccion === parsearDireccion(subred.broadcast)) return 'esElBroadcast'
  const primer = parsearDireccion(subred.primer_host) ?? 0
  const ultimo = parsearDireccion(subred.ultimo_host) ?? 0
  return campo === 'broadcast' && direccion >= primer && direccion <= ultimo ? 'esUnHost' : null
}

function wildcardDe(mascara: string): number | null {
  const valor = parsearDireccion(mascara)
  return valor === null ? null : 2 ** 32 - 1 - valor
}
