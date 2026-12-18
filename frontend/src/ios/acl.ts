/** ACL estándar y extendidas, con el mismo texto y los mismos avisos que ios/acl.py de la API. */
import { ErrorDeDominio, intentar, type TipoAcl } from '../dominio/errores.ts'
import { normalizarSubinterfaz } from '../dominio/interfaces.ts'
import { parsearDireccion, parsearRed } from '../dominio/ipv4.ts'
import type { SubredAsignada } from '../dominio/vlsm.ts'
import { enteroAIp, tamanoBloque } from '../lib/ip.ts'
import type { Bloque, Consejo } from './configuracion.ts'
import { armarConfiguracion } from './generador.ts'

export type Protocolo = 'ip' | 'tcp' | 'udp' | 'icmp'

export interface ReglaAcl {
  accion: 'permit' | 'deny'
  /** Solo en extendidas; null es ip. */
  protocolo: Protocolo | null
  /** 'any', una IP (host) o una red con prefijo. */
  origen: string
  /** Obligatorio en extendidas. */
  destino: string | null
  /** Puerto de destino, solo tcp y udp. */
  puerto: number | null
  puertoHasta: number | null
  comentario: string | null
}

export interface ConfigAcl {
  tipo: TipoAcl
  nombre: string
  reglas: ReglaAcl[]
  aplicar: { interfaz: string; direccion: 'in' | 'out' } | null
}

/**
 * Origen o destino de una regla en la pestaña: una subred del plan, any o una dirección escrita.
 * La subred va por nombre: al recalcular, VLSM puede cambiarles el orden y la red.
 */
export type Extremo = { tipo: 'cualquiera' } | { tipo: 'subred'; nombre: string } | { tipo: 'escrita'; texto: string }

/** Una regla tal como se edita en la pestaña ACL; el puerto, como se escribió. */
export interface ReglaEditable {
  accion: 'permit' | 'deny'
  protocolo: Protocolo
  origen: Extremo
  destino: Extremo
  puerto: string
}

/** Lo que se elige en la pestaña ACL. Una interfaz vacía deja la lista sin aplicar. */
export interface OpcionesAcl {
  tipo: TipoAcl
  nombre: string
  reglas: ReglaEditable[]
  interfaz: string
  direccion: 'in' | 'out'
}

export const OPCIONES_ACL_INICIALES: OpcionesAcl = {
  tipo: 'extendida',
  nombre: 'ACL1',
  reglas: [],
  interfaz: '',
  direccion: 'in',
}

/** La regla que agrega el botón: deja pasar la primera subred del plan hacia cualquier lado. */
export function nuevaRegla(subredes: readonly SubredAsignada[]): ReglaEditable {
  return {
    accion: 'permit',
    protocolo: 'ip',
    origen: subredes.length > 0 ? { tipo: 'subred', nombre: subredes[0].nombre } : { tipo: 'cualquiera' },
    destino: { tipo: 'cualquiera' },
    puerto: '',
  }
}

/** De la pestaña a la ACL: lo que no corresponde al tipo o al protocolo elegido no se manda. */
export function configurarAcl(subredes: readonly SubredAsignada[], opciones: OpcionesAcl, comentario: string): Bloque {
  const extendida = opciones.tipo === 'extendida'
  const extremo = (e: Extremo): string => {
    if (e.tipo === 'cualquiera') return 'any'
    if (e.tipo === 'escrita') return e.texto
    const subred = subredes.find((s) => s.nombre === e.nombre)
    // Si el plan cambió y esa subred ya no está, mejor un error que dejar pasar cualquier cosa.
    return subred ? `${subred.red}/${subred.prefijo}` : ''
  }
  const puerto = (r: ReglaEditable): number | null => {
    if (!extendida || (r.protocolo !== 'tcp' && r.protocolo !== 'udp') || r.puerto.trim() === '') return null
    return /^\d{1,5}$/.test(r.puerto.trim()) ? Number(r.puerto.trim()) : Number.NaN
  }
  const interfaz = opciones.interfaz.trim()
  return generarAcl(
    {
      tipo: opciones.tipo,
      nombre: opciones.nombre.trim(),
      reglas: opciones.reglas.map((r) => ({
        accion: r.accion,
        protocolo: extendida ? r.protocolo : null,
        origen: extremo(r.origen),
        destino: extendida ? extremo(r.destino) : null,
        puerto: puerto(r),
        puertoHasta: null,
        comentario: null,
      })),
      aplicar: interfaz ? { interfaz, direccion: opciones.direccion } : null,
    },
    comentario,
  )
}

// Los mismos patrones que NombreIos y Descripcion de la API: nada que pueda colar otra línea.
const NOMBRE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,31}$/
const COMENTARIO = /^[A-Za-z0-9][A-Za-z0-9 _.,:()/+-]{0,79}$/
const PUERTO_MAXIMO = 65535
const NUMEROS: Record<TipoAcl, readonly [number, number][]> = {
  estandar: [
    [1, 99],
    [1300, 1999],
  ],
  extendida: [
    [100, 199],
    [2000, 2699],
  ],
}
const CUALQUIERA: Red = { inicio: 0, prefijo: 0 }

interface Red {
  inicio: number
  prefijo: number
}

/** Lo que la regla deja pasar o bloquea, para comparar reglas entre sí. */
interface Alcance {
  protocolo: Protocolo
  origen: Red
  destino: Red
  puertos: readonly [number, number] | null
}

export function generarAcl(c: ConfigAcl, comentario: string): Bloque {
  validarDatos(c)
  const aplicar = c.aplicar && { ...c.aplicar, interfaz: leerInterfaz(c.aplicar.interfaz) }
  validarNumero(c)
  const traducidas = c.reglas.map((r, i) => traducir(r, c.tipo, i + 1))

  const lineas = [
    `ip access-list ${c.tipo === 'estandar' ? 'standard' : 'extended'} ${c.nombre}`,
    ...traducidas.flatMap(({ texto }, i) => [...(c.reglas[i].comentario ? [` remark ${c.reglas[i].comentario}`] : []), ` ${texto}`]),
    'exit',
    ...(aplicar ? [`interface ${aplicar.interfaz}`, ` ip access-group ${c.nombre} ${aplicar.direccion}`, 'exit'] : []),
  ]
  return { texto: armarConfiguracion(comentario, lineas), consejos: consejos(c, traducidas.map((t) => t.alcance)) }
}

/** Lo que la API rechaza antes de mirar las reglas: nombres, comentarios y puertos fuera de forma. */
function validarDatos(c: ConfigAcl): void {
  if (!NOMBRE.test(c.nombre)) throw new ErrorDeDominio({ codigo: 'acl-nombre-invalido', texto: c.nombre })
  if (c.reglas.length === 0) throw new ErrorDeDominio({ codigo: 'acl-sin-reglas' })
  c.reglas.forEach((r, i) => {
    if (![r.puerto, r.puertoHasta].every((p) => p === null || (Number.isInteger(p) && p >= 1 && p <= PUERTO_MAXIMO))) {
      throw new ErrorDeDominio({ codigo: 'acl-puerto-invalido', regla: i + 1 })
    }
    if (r.comentario !== null && !COMENTARIO.test(r.comentario)) {
      throw new ErrorDeDominio({ codigo: 'acl-comentario-invalido', regla: i + 1 })
    }
  })
}

function leerInterfaz(texto: string): string {
  const interfaz = normalizarSubinterfaz(texto)
  if (interfaz === null) throw new ErrorDeDominio({ codigo: 'acl-interfaz-invalida', texto: texto.trim() })
  return interfaz
}

function validarNumero(c: ConfigAcl): void {
  if (!/^\d+$/.test(c.nombre)) return
  const numero = Number(c.nombre)
  if (!NUMEROS[c.tipo].some(([desde, hasta]) => numero >= desde && numero <= hasta)) {
    throw new ErrorDeDominio({ codigo: 'acl-numero-fuera-de-rango', tipo: c.tipo })
  }
}

function traducir(r: ReglaAcl, tipo: TipoAcl, n: number): { texto: string; alcance: Alcance } {
  const origen = leerDireccion(r.origen, n)
  if (tipo === 'estandar') {
    if (r.protocolo || r.destino || r.puerto || r.puertoHasta) {
      throw new ErrorDeDominio({ codigo: 'acl-estandar-solo-origen', regla: n })
    }
    return {
      texto: `${r.accion} ${origen.ios}`,
      alcance: { protocolo: 'ip', origen: origen.red, destino: CUALQUIERA, puertos: null },
    }
  }

  if (r.destino === null) throw new ErrorDeDominio({ codigo: 'acl-sin-destino', regla: n })
  const destino = leerDireccion(r.destino, n)
  const protocolo = r.protocolo ?? 'ip'
  if (r.puertoHasta !== null && r.puerto === null) throw new ErrorDeDominio({ codigo: 'acl-hasta-sin-puerto', regla: n })
  let puertos: [number, number] | null = null
  let sufijo = ''
  if (r.puerto !== null) {
    if (protocolo !== 'tcp' && protocolo !== 'udp') throw new ErrorDeDominio({ codigo: 'acl-puerto-sin-tcp-udp', regla: n })
    const hasta = r.puertoHasta ?? r.puerto
    if (hasta < r.puerto) {
      throw new ErrorDeDominio({ codigo: 'acl-puertos-invertidos', regla: n, desde: r.puerto, hasta })
    }
    puertos = [r.puerto, hasta]
    sufijo = hasta === r.puerto ? ` eq ${r.puerto}` : ` range ${r.puerto} ${hasta}`
  }
  return {
    texto: `${r.accion} ${protocolo} ${origen.ios} ${destino.ios}${sufijo}`,
    alcance: { protocolo, origen: origen.red, destino: destino.red, puertos },
  }
}

/** 'any', una IP (host) o una red con prefijo, en la sintaxis de IOS con wildcard. */
function leerDireccion(texto: string, n: number): { ios: string; red: Red } {
  const limpio = texto.trim()
  if (limpio.toLowerCase() === 'any') return { ios: 'any', red: CUALQUIERA }
  const invalida = new ErrorDeDominio({ codigo: 'acl-direccion-invalida', regla: n, texto: limpio })
  if (!limpio.includes('/')) {
    const ip = parsearDireccion(limpio)
    if (ip === null) throw invalida
    return { ios: `host ${enteroAIp(ip)}`, red: { inicio: ip, prefijo: 32 } }
  }
  const ip = parsearDireccion(limpio.split('/')[0])
  const { valor: red } = intentar(() => parsearRed(limpio))
  if (ip === null || red === null) throw invalida
  if (ip !== red.inicio) {
    throw new ErrorDeDominio({ codigo: 'acl-bits-de-host', regla: n, texto: limpio, red: `${enteroAIp(red.inicio)}/${red.prefijo}` })
  }
  if (red.prefijo === 32) return { ios: `host ${enteroAIp(red.inicio)}`, red }
  if (red.prefijo === 0) return { ios: 'any', red }
  return { ios: `${enteroAIp(red.inicio)} ${enteroAIp(tamanoBloque(red.prefijo) - 1)}`, red }
}

function dentro(chica: Red, grande: Red): boolean {
  return (
    chica.prefijo >= grande.prefijo &&
    chica.inicio >= grande.inicio &&
    chica.inicio + tamanoBloque(chica.prefijo) <= grande.inicio + tamanoBloque(grande.prefijo)
  )
}

/** Si `anterior` ya decide todo el tráfico de `posterior`, esta nunca se evalúa. */
function cubre(anterior: Alcance, posterior: Alcance): boolean {
  if (anterior.protocolo !== 'ip' && anterior.protocolo !== posterior.protocolo) return false
  if (!dentro(posterior.origen, anterior.origen) || !dentro(posterior.destino, anterior.destino)) return false
  if (anterior.puertos === null) return true
  return (
    posterior.puertos !== null &&
    anterior.puertos[0] <= posterior.puertos[0] &&
    posterior.puertos[1] <= anterior.puertos[1]
  )
}

/** Los mismos avisos que la API, en su orden. */
function consejos(c: ConfigAcl, alcances: readonly Alcance[]): Consejo[] {
  const tapadas = alcances.flatMap((posterior, j): Consejo[] => {
    const i = alcances.slice(0, j).findIndex((anterior) => cubre(anterior, posterior))
    return i === -1 ? [] : [{ codigo: 'acl-regla-tapada', regla: j + 1, por: i + 1 }]
  })
  return [
    ...tapadas,
    ...(c.reglas.every((r) => r.accion === 'deny') ? [{ codigo: 'acl-solo-deny' } as const] : []),
    ...(c.aplicar ? [{ codigo: 'acl-ubicacion', tipo: c.tipo } as const] : []),
  ]
}
