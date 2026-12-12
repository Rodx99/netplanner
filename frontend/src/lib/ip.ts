import type { PlanVlsm, SubredAsignada } from '../api/vlsm'

export function ipAEntero(ip: string): number {
  return ip.split('.').reduce((total, octeto) => total * 256 + Number(octeto), 0)
}

export function enteroAIp(n: number): string {
  return [24, 16, 8, 0].map((bits) => Math.floor(n / 2 ** bits) % 256).join('.')
}

/** '192.168.10.0/24' -> '192.168.10.255' */
export function ultimaDireccion(cidr: string): string {
  const [ip, prefijo] = cidr.split('/')
  return enteroAIp(ipAEntero(ip) + tamanoBloque(Number(prefijo)) - 1)
}

export function tamanoBloque(prefijo: number): number {
  return 2 ** (32 - prefijo)
}

export type Segmento =
  | { tipo: 'subred'; indice: number; inicio: number; tamano: number; subred: SubredAsignada }
  | { tipo: 'libre'; inicio: number; tamano: number; cidr: string }

/** Subredes y bloques libres ordenados por dirección: el mapa completo de la red. */
export function segmentosDelMapa(plan: PlanVlsm): Segmento[] {
  const subredes: Segmento[] = plan.subredes.map((subred, indice) => ({
    tipo: 'subred',
    indice,
    inicio: ipAEntero(subred.red),
    tamano: tamanoBloque(subred.prefijo),
    subred,
  }))
  const libres: Segmento[] = plan.espacio_libre.map((cidr) => {
    const [ip, prefijo] = cidr.split('/')
    return { tipo: 'libre', inicio: ipAEntero(ip), tamano: tamanoBloque(Number(prefijo)), cidr }
  })
  return [...subredes, ...libres].sort((a, b) => a.inicio - b.inicio)
}

export function formatearNumero(n: number): string {
  return n.toLocaleString('es-BO')
}
