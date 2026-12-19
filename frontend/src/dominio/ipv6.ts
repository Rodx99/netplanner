/**
 * Subdivisión de prefijos IPv6 con las mismas reglas que `ipaddress` de Python (dominio/ipv6.py de la API).
 * Todo con BigInt: 128 bits no entran en un `number`.
 */
import { enteroAIp } from '../lib/ip.ts'
import { parsearDireccion } from './ipv4.ts'
import { ErrorDeDominio } from './errores.ts'

export const LIMITE_SUBREDES = 1024

/** El tipo de dirección, como `tipo_ipv6` de la API; el texto lo pone la capa de idiomas. */
export type TipoIpv6 = 'documentacion' | 'enlace-local' | 'ula' | 'multicast' | 'unicast-global' | 'otro'

export interface PlanIpv6 {
  prefijo: string
  nuevoPrefijo: number
  tipo: TipoIpv6
  totalSubredes: bigint
  /** Las primeras, hasta `LIMITE_SUBREDES` o la cantidad pedida. */
  subredes: string[]
  truncado: boolean
}

interface RedIpv6 {
  inicio: bigint
  prefijo: number
}

const BITS = 128
const GRUPOS = 8
const TODOS_UNO = (1n << 128n) - 1n
// Lo que acepta la API en el campo prefijo y lo que `ipaddress` acepta en una dirección.
const LARGO_MAXIMO_PREFIJO = 50
const LARGO_MAXIMO_DIRECCION = 45
const GRUPO = /^[0-9A-Fa-f]{1,4}$/
const TIPOS: readonly [RedIpv6, TipoIpv6][] = [
  [{ inicio: 0x2001_0db8n << 96n, prefijo: 32 }, 'documentacion'],
  [{ inicio: 0xfe80n << 112n, prefijo: 10 }, 'enlace-local'],
  [{ inicio: 0xfc00n << 112n, prefijo: 7 }, 'ula'],
  [{ inicio: 0xff00n << 112n, prefijo: 8 }, 'multicast'],
  [{ inicio: 0x2000n << 112n, prefijo: 3 }, 'unicast-global'],
]
// Los mismos espacios que quita `str.strip()` de Python; `trim()` de JS quita además el BOM y no quita estos.
const ESPACIO = String.raw`[\t\n\v\f\r \x1c-\x1f\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]`
const ESPACIOS = new RegExp(`^${ESPACIO}+|${ESPACIO}+$`, 'g')

export function subdividirIpv6(prefijo: string, nuevoPrefijo: number, cantidad: number | null = null): PlanIpv6 {
  const red = parsearRedIpv6(prefijo)
  if (!Number.isInteger(nuevoPrefijo) || nuevoPrefijo <= red.prefijo || nuevoPrefijo > BITS) {
    throw new ErrorDeDominio({ codigo: 'ipv6-nuevo-prefijo', desde: red.prefijo + 1 })
  }
  if (cantidad !== null && (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > LIMITE_SUBREDES)) {
    throw new ErrorDeDominio({ codigo: 'ipv6-cantidad' })
  }

  const total = 1n << BigInt(nuevoPrefijo - red.prefijo)
  const pedidas = BigInt(cantidad ?? LIMITE_SUBREDES)
  const cuantas = Number(total < pedidas ? total : pedidas)
  const paso = 1n << BigInt(BITS - nuevoPrefijo)
  const subredes = Array.from({ length: cuantas }, (_, i) => `${comprimirIpv6(red.inicio + BigInt(i) * paso)}/${nuevoPrefijo}`)
  return {
    prefijo: `${comprimirIpv6(red.inicio)}/${red.prefijo}`,
    nuevoPrefijo,
    tipo: TIPOS.find(([bloque]) => dentro(red, bloque))?.[1] ?? 'otro',
    totalSubredes: total,
    subredes,
    truncado: BigInt(subredes.length) < total,
  }
}

/** Según RFC 5952: minúsculas, sin ceros a la izquierda y `::` en el tramo de ceros más largo (el primero si empatan). */
export function comprimirIpv6(valor: bigint): string {
  // Las IPv4 mapeadas van con la IPv4 al final (RFC 5952 §5), como las escribe Python desde la 3.13.
  if (valor >> 32n === 0xffffn) return `::ffff:${enteroAIp(Number(valor & 0xffff_ffffn))}`

  const grupos = Array.from({ length: GRUPOS }, (_, i) => Number((valor >> BigInt(BITS - 16 * (i + 1))) & 0xffffn))
  let mejor = { inicio: -1, largo: 0 }
  let inicio = -1
  grupos.forEach((grupo, i) => {
    if (grupo !== 0) {
      inicio = -1
      return
    }
    if (inicio === -1) inicio = i
    if (i - inicio + 1 > mejor.largo) mejor = { inicio, largo: i - inicio + 1 }
  })
  const hex = grupos.map((g) => g.toString(16))
  // Un solo grupo de ceros no se comprime.
  if (mejor.largo < 2) return hex.join(':')
  return `${hex.slice(0, mejor.inicio).join(':')}::${hex.slice(mejor.inicio + mejor.largo).join(':')}`
}

/** Una dirección IPv6 (sin prefijo) como la lee `ipaddress.IPv6Address`, o null si no lo es. */
export function parsearIpv6(texto: string): bigint | null {
  if (texto === '' || texto.length > LARGO_MAXIMO_DIRECCION) return null
  const partes = texto.split(':')
  if (partes.length < 3) return null

  // Una IPv4 al final ocupa los dos últimos grupos.
  const ultima = partes[partes.length - 1]
  if (ultima.includes('.')) {
    const ipv4 = parsearDireccion(ultima)
    if (ipv4 === null) return null
    partes.splice(-1, 1, Math.floor(ipv4 / 0x10000).toString(16), (ipv4 % 0x10000).toString(16))
  }
  if (partes.length > GRUPOS + 1) return null

  // El '::' es una parte vacía que no está en los extremos; solo puede haber uno.
  const vacias = partes.slice(1, -1).flatMap((p, i) => (p === '' ? [i + 1] : []))
  if (vacias.length > 1) return null
  let altas: string[]
  let bajas: string[]
  if (vacias.length === 1) {
    altas = partes.slice(0, vacias[0])
    bajas = partes.slice(vacias[0] + 1)
    if (altas[0] === '') {
      if (altas.length !== 1) return null
      altas = []
    }
    if (bajas[bajas.length - 1] === '') {
      if (bajas.length !== 1) return null
      bajas = []
    }
    if (altas.length + bajas.length >= GRUPOS) return null
  } else {
    if (partes.length !== GRUPOS || partes[0] === '' || partes[partes.length - 1] === '') return null
    altas = partes
    bajas = []
  }

  if (![...altas, ...bajas].every((p) => GRUPO.test(p))) return null
  const valorDe = (grupos: string[]) => grupos.reduce((total, p) => (total << 16n) | BigInt(Number.parseInt(p, 16)), 0n)
  return (valorDe(altas) << BigInt(16 * (GRUPOS - altas.length))) | valorDe(bajas)
}

/** 'prefijo/largo' como lo lee `IPv6Network(texto, strict=False)`: los bits de host se ponen en cero. */
function parsearRedIpv6(texto: string): RedIpv6 {
  const limpio = texto.replace(ESPACIOS, '')
  if (!texto.includes('/')) throw new ErrorDeDominio({ codigo: 'ipv6-sin-prefijo', texto: limpio })
  const invalida = new ErrorDeDominio({ codigo: 'ipv6-invalida', texto: limpio })
  // Una zona (fe80::1%eth0) nombra la interfaz de un equipo: no tiene sentido al repartir un prefijo.
  if (texto.length > LARGO_MAXIMO_PREFIJO || limpio.includes('%')) throw invalida

  const partes = limpio.split('/')
  if (partes.length !== 2 || !/^\d+$/.test(partes[1]) || Number(partes[1]) > BITS) throw invalida
  const direccion = parsearIpv6(partes[0])
  if (direccion === null) throw invalida
  const prefijo = Number(partes[1])
  const mascara = TODOS_UNO ^ ((1n << BigInt(BITS - prefijo)) - 1n)
  return { inicio: direccion & mascara, prefijo }
}

function dentro(red: RedIpv6, bloque: RedIpv6): boolean {
  const corrimiento = BigInt(BITS - bloque.prefijo)
  return red.prefijo >= bloque.prefijo && red.inicio >> corrimiento === bloque.inicio >> corrimiento
}
