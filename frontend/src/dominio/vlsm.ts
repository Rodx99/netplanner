/** Plan VLSM: reparte una red entre pedidos de hosts, de mayor a menor. Da lo mismo que la API en Python. */
import { enteroAIp, tamanoBloque } from '../lib/ip.ts'
import { ErrorDeDominio } from './errores.ts'
import { mascaraDe, parsearRed } from './ipv4.ts'

export interface Requerimiento {
  nombre: string
  hosts: number
}

/** Los nombres de los campos son los de la respuesta de POST /api/v1/vlsm. */
export interface SubredAsignada {
  nombre: string
  hosts_solicitados: number
  hosts_utiles: number
  red: string
  prefijo: number
  mascara: string
  primer_host: string
  ultimo_host: string
  broadcast: string
}

export interface PlanVlsm {
  red: string
  subredes: SubredAsignada[]
  direcciones_usadas: number
  direcciones_libres: number
  porcentaje_uso: number
  espacio_libre: string[]
}

const DIRECCIONES_IPV4 = 2 ** 32
// Una subred de hosts necesita red y broadcast, así que el bloque mínimo es un /30.
const BITS_MINIMOS = 2

/** Prefijo más largo cuyo bloque contiene los hosts más red y broadcast. */
export function prefijoPara(hosts: number): number {
  return 32 - Math.max(BITS_MINIMOS, bitsDe(hosts + 1))
}

export function planificarVlsm(redCidr: string, requerimientos: readonly Requerimiento[]): PlanVlsm {
  const red = parsearRed(redCidr)
  validar(requerimientos)

  // sort es estable: a igual cantidad de hosts se respeta el orden en que llegaron.
  const ordenados = [...requerimientos].sort((a, b) => b.hosts - a.hosts)
  const total = tamanoBloque(red.prefijo)
  const usadas = ordenados.reduce((suma, r) => suma + tamanoBloque(prefijoPara(r.hosts)), 0)
  const cidr = `${enteroAIp(red.inicio)}/${red.prefijo}`
  if (usadas > total) {
    throw new ErrorDeDominio({
      codigo: 'no-alcanza',
      red: cidr,
      necesarias: usadas,
      disponibles: total,
      prefijo: usadas > DIRECCIONES_IPV4 ? null : 32 - bitsDe(usadas - 1),
    })
  }

  // Al asignar de mayor a menor cada bloque empieza alineado a su tamaño, sin huecos.
  const subredes: SubredAsignada[] = []
  let inicio = red.inicio
  for (const requerimiento of ordenados) {
    const prefijo = prefijoPara(requerimiento.hosts)
    subredes.push(asignar(requerimiento, inicio, prefijo))
    inicio += tamanoBloque(prefijo)
  }

  return {
    red: cidr,
    subredes,
    direcciones_usadas: usadas,
    direcciones_libres: total - usadas,
    porcentaje_uso: porcentaje(usadas, total),
    espacio_libre: bloquesCidr(inicio, red.inicio + total),
  }
}

/** Cuántos bits ocupa el número en binario, como int.bit_length() de Python. Sin clz32, que se corta en 2^32. */
function bitsDe(n: number): number {
  let bits = 0
  for (let resto = n; resto >= 1; resto = Math.floor(resto / 2)) bits++
  return bits
}

function validar(requerimientos: readonly Requerimiento[]): void {
  if (requerimientos.length === 0) throw new ErrorDeDominio({ codigo: 'sin-subredes' })
  const vistos = new Set<string>()
  for (const [i, { nombre, hosts }] of requerimientos.entries()) {
    const clave = nombre.trim().toLowerCase()
    if (clave === '') throw new ErrorDeDominio({ codigo: 'sin-nombre', posicion: i + 1 })
    if (!Number.isInteger(hosts) || hosts < 1) {
      throw new ErrorDeDominio({ codigo: 'hosts-invalidos', nombre })
    }
    if (vistos.has(clave)) throw new ErrorDeDominio({ codigo: 'nombre-repetido', nombre })
    vistos.add(clave)
  }
}

function asignar(requerimiento: Requerimiento, inicio: number, prefijo: number): SubredAsignada {
  const broadcast = inicio + tamanoBloque(prefijo) - 1
  return {
    nombre: requerimiento.nombre,
    hosts_solicitados: requerimiento.hosts,
    hosts_utiles: tamanoBloque(prefijo) - 2,
    red: enteroAIp(inicio),
    prefijo,
    mascara: mascaraDe(prefijo),
    primer_host: enteroAIp(inicio + 1),
    ultimo_host: enteroAIp(broadcast - 1),
    broadcast: enteroAIp(broadcast),
  }
}

/** Dos decimales. En el medio exacto va al par, como round() de Python: 3,125 es 3,12 y no 3,13. */
function porcentaje(parte: number, total: number): number {
  const centesimos = (parte * 10_000) / total // sin error: total es potencia de 2
  const abajo = Math.floor(centesimos)
  const resto = centesimos - abajo
  const sube = resto > 0.5 || (resto === 0.5 && abajo % 2 === 1)
  return (sube ? abajo + 1 : abajo) / 100
}

/** Parte un tramo libre en los bloques CIDR más grandes que empiezan alineados a su tamaño. */
function bloquesCidr(desde: number, hasta: number): string[] {
  const bloques: string[] = []
  let inicio = desde
  while (inicio < hasta) {
    let prefijo = 32
    while (prefijo > 0 && entraAlineado(inicio, prefijo - 1, hasta)) prefijo--
    bloques.push(`${enteroAIp(inicio)}/${prefijo}`)
    inicio += tamanoBloque(prefijo)
  }
  return bloques
}

function entraAlineado(inicio: number, prefijo: number, hasta: number): boolean {
  const tamano = tamanoBloque(prefijo)
  return inicio % tamano === 0 && inicio + tamano <= hasta
}
