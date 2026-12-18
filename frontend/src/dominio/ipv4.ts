/** Lectura de direcciones y redes IPv4 con las mismas reglas que el módulo `ipaddress` de Python. */
import { enteroAIp, tamanoBloque } from '../lib/ip.ts'
import { ErrorDeDominio } from './errores.ts'

export interface Red {
  inicio: number
  prefijo: number
}

const DIRECCION_MAXIMA = 2 ** 32 - 1
// Sin ceros a la izquierda: hay sistemas que leen 010 como octal.
const OCTETO = /^(?:0|[1-9]\d{0,2})$/

export function parsearDireccion(texto: string): number | null {
  const octetos = texto.split('.')
  if (octetos.length !== 4) return null
  let direccion = 0
  for (const octeto of octetos) {
    if (!OCTETO.test(octeto) || Number(octeto) > 255) return null
    direccion = direccion * 256 + Number(octeto)
  }
  return direccion
}

/** Lee 'a.b.c.d/n' o 'a.b.c.d/máscara'. Exige el prefijo para no adivinar la máscara. */
export function parsearRed(texto: string): Red {
  const limpio = texto.trim()
  if (!limpio.includes('/')) throw new ErrorDeDominio({ codigo: 'red-sin-prefijo', texto: limpio })

  const [ip, mascara, ...sobra] = limpio.split('/')
  const direccion = parsearDireccion(ip)
  const prefijo = prefijoDe(mascara)
  if (direccion === null || prefijo === null || sobra.length > 0) {
    throw new ErrorDeDominio({ codigo: 'red-invalida', texto: limpio })
  }
  const tamano = tamanoBloque(prefijo)
  return { inicio: Math.floor(direccion / tamano) * tamano, prefijo }
}

export function mascaraDe(prefijo: number): string {
  return enteroAIp(2 ** 32 - tamanoBloque(prefijo))
}

function prefijoDe(texto: string): number | null {
  if (/^\d+$/.test(texto)) return Number(texto) <= 32 ? Number(texto) : null
  const mascara = parsearDireccion(texto)
  if (mascara === null) return null
  // Primero como máscara (255.255.255.0) y después como comodín (0.0.0.255).
  return prefijoDeComodin(DIRECCION_MAXIMA - mascara) ?? prefijoDeComodin(mascara)
}

/** Un comodín válido es una tira de ceros seguida de una de unos, así que sumarle 1 no comparte ningún bit. */
function prefijoDeComodin(comodin: number): number | null {
  return (comodin & (comodin + 1)) === 0 ? Math.clz32(comodin) : null
}
