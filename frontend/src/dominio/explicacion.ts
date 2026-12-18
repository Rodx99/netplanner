/** Los números de la cuenta que hace un estudiante a mano para cada subred. */
import { tamanoBloque } from '../lib/ip.ts'
import type { SubredAsignada } from './vlsm.ts'

export interface Explicacion {
  subred: SubredAsignada
  /** Hosts más red y broadcast. */
  necesarias: number
  /** Bits de host: el bloque es 2^bits y el prefijo, 32 − bits. */
  bits: number
  bloque: number
  /** Broadcast de la subred anterior; null en la primera. */
  anterior: string | null
}

export function explicar(subredes: readonly SubredAsignada[]): Explicacion[] {
  return subredes.map((subred, i) => ({
    subred,
    necesarias: subred.hosts_solicitados + 2,
    bits: 32 - subred.prefijo,
    bloque: tamanoBloque(subred.prefijo),
    anterior: i === 0 ? null : subredes[i - 1].broadcast,
  }))
}
