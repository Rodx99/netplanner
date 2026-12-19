/**
 * El ejercicio completo dentro del link. Va después de `#` porque esa parte se queda en el navegador: nunca
 * se manda al servidor. Lo que se lee se trata como ajeno, porque cualquiera puede armar un link a mano.
 */
import { OPCIONES_INICIALES, type OpcionesConfig } from '../ios/configuracion.ts'

/** Lo que se escribe en el formulario, todavía como texto. */
export interface Ejercicio {
  red: string
  subredes: { nombre: string; hosts: string }[]
}

/** Resolver muestra todo; practicar oculta las respuestas para que la persona las escriba. */
export type Modo = 'resolver' | 'practicar'

/** La página tiene dos herramientas: el plan VLSM de IPv4 y la división de un prefijo IPv6. */
export type Herramienta = 'ipv4' | 'ipv6'

/** Lo que se escribe en la sección IPv6, todavía como texto. Una cantidad vacía muestra las primeras. */
export interface PedidoIpv6 {
  prefijo: string
  nuevo: string
  cantidad: string
}

export const PEDIDO_IPV6_INICIAL: PedidoIpv6 = { prefijo: '2001:db8:acad::/48', nuevo: '64', cantidad: '8' }

export interface Compartido {
  /** Null solo en IPv6, cuando el ejercicio de IPv4 es el ejemplo y no hace falta llevarlo. */
  ejercicio: Ejercicio | null
  opciones: OpcionesConfig
  modo: Modo
  /** Sin herramienta es IPv4: así abren los links de antes. */
  herramienta?: Herramienta
  ipv6?: PedidoIpv6
}

export const SUBREDES_MAXIMAS = 256
export const LARGO_RED = 50
export const LARGO_NOMBRE = 60
export const LARGO_OPCION = 50

const OPCIONES_DE_TEXTO = ['router', 'troncal', 'dns'] as const
/**
 * Caracteres de control, separadores de línea y los que dan vuelta el texto. En un nombre no sirven para nada y
 * un link armado a mano los puede usar para disfrazar lo que muestra la página. Deja pasar el que une emojis.
 */
const INVISIBLES = '\\p{Cc}\\p{Zl}\\p{Zp}\\u061C\\u200E\\u200F\\u202A-\\u202E\\u2066-\\u2069'
const LETRA = `[^${INVISIBLES}]`
// 'cantidad:nombre'. El número va primero para que el nombre pueda llevar dos puntos.
const SUBRED = new RegExp(`^(\\d{1,10}):(${LETRA}{1,${LARGO_NOMBRE}})$`, 'u')
const VLAN = new RegExp(`^(\\d{0,4}):(${LETRA}{1,${LARGO_NOMBRE}})$`, 'u')
const TODOS_LOS_INVISIBLES = new RegExp(`[${INVISIBLES}]`, 'gu')
const ALGUN_INVISIBLE = new RegExp(`[${INVISIBLES}]`, 'u')
// El nuevo prefijo va hasta 128 y la cantidad hasta 1024: alcanza con tres y cuatro cifras.
const PREFIJO_NUEVO = /^\d{0,3}$/
const CANTIDAD = /^\d{0,4}$/

/** Para lo que se escribe en el formulario: así lo que se ve es lo que se comparte. */
export function quitarInvisibles(texto: string): string {
  return texto.replace(TODOS_LOS_INVISIBLES, '')
}

/**
 * '#red=192.168.10.0/24&s=100:TI&s=50:Ventas'. Las opciones viajan solo si cambiaron. En IPv6 se agrega
 * '&herramienta=ipv6&p6=2001:db8:acad::/48&n6=64&c6=8', y el ejercicio de IPv4 solo si lo hay.
 */
export function crearHash({ ejercicio, opciones, modo, herramienta, ipv6 }: Compartido): string {
  const deIpv4 = ejercicio
    ? [
        ['red', ejercicio.red],
        ...ejercicio.subredes.map((s) => ['s', `${s.hosts}:${s.nombre}`]),
        ...Array.from(opciones.vlans, ([nombre, vlan]) => ['v', `${vlan}:${nombre}`]),
        ...OPCIONES_DE_TEXTO.filter((o) => opciones[o] !== OPCIONES_INICIALES[o]).map((o) => [o, opciones[o]]),
        ...(opciones.dot1q ? [['enc', '1']] : []),
        ...(modo === 'practicar' ? [['modo', 'practica']] : []),
      ]
    : []
  const pedido = ipv6 ?? PEDIDO_IPV6_INICIAL
  const deIpv6 =
    herramienta === 'ipv6'
      ? [
          ['herramienta', 'ipv6'],
          ['p6', pedido.prefijo],
          ['n6', pedido.nuevo],
          ...(pedido.cantidad === '' ? [] : [['c6', pedido.cantidad]]),
        ]
      : []
  const parametros = new URLSearchParams([...deIpv4, ...deIpv6])
  // Después de `#` no hace falta codificar `/` ni `:`, y así el link se puede leer.
  return `#${parametros.toString().replaceAll('%2F', '/').replaceAll('%3A', ':')}`
}

export function leerHash(hash: string): Compartido | 'vacio' | 'danado' {
  const texto = hash.replace(/^#/, '')
  if (texto === '') return 'vacio'

  const parametros = new URLSearchParams(texto)
  const red = parametros.get('red') ?? ''
  const subredes = leerPares(parametros.getAll('s'), SUBRED)
  const vlans = leerPares(parametros.getAll('v'), VLAN)
  const [router, troncal, dns] = OPCIONES_DE_TEXTO.map((o) => parametros.get(o) ?? OPCIONES_INICIALES[o])
  // 'enc=1' marca un switch que pide dot1q; un link viejo no lo trae.
  const enc = parametros.get('enc')
  // 'modo=practica' abre con las respuestas ocultas; las respuestas de alguien no viajan en el link.
  const modo = parametros.get('modo')
  const herramienta = parametros.get('herramienta')
  const enIpv6 = herramienta === 'ipv6'
  // Un link de IPv6 puede venir sin ejercicio de IPv4: se abre con el ejemplo detrás.
  const sinIpv4 = enIpv6 && red === '' && parametros.getAll('s').length === 0
  const ipv6 = enIpv6 ? leerPedidoIpv6(parametros) : null
  if (enIpv6 && ipv6 === null) return 'danado'
  if (herramienta !== null && herramienta !== 'ipv6' && herramienta !== 'ipv4') return 'danado'

  // Un link solo de IPv6 no trae red ni subredes, pero lo demás que traiga se revisa igual.
  const ejercicioBien =
    sinIpv4 ||
    (red !== '' &&
      red.length <= LARGO_RED &&
      subredes !== null &&
      subredes.length > 0 &&
      subredes.length <= SUBREDES_MAXIMAS &&
      subredes.every(([, nombre]) => nombre !== ''))
  const bien =
    ejercicioBien &&
    vlans !== null &&
    vlans.length <= SUBREDES_MAXIMAS &&
    [router, troncal, dns].every((o) => o.length <= LARGO_OPCION) &&
    (enc === null || enc === '1') &&
    (modo === null || modo === 'practica')
  if (!bien) return 'danado'

  return {
    ejercicio: sinIpv4 || subredes === null ? null : { red, subredes: subredes.map(([hosts, nombre]) => ({ nombre, hosts })) },
    opciones: sinIpv4
      ? OPCIONES_INICIALES
      : { router, troncal, dns, vlans: new Map((vlans ?? []).map(([vlan, nombre]) => [nombre, vlan])), dot1q: enc === '1' },
    modo: !sinIpv4 && modo === 'practica' ? 'practicar' : 'resolver',
    ...(ipv6 ? { herramienta: 'ipv6' as const, ipv6 } : {}),
  }
}

/** 'p6', 'n6' y 'c6', con lo de siempre en lo que no venga; null si alguno no tiene la forma que corresponde. */
function leerPedidoIpv6(parametros: URLSearchParams): PedidoIpv6 | null {
  const prefijo = parametros.get('p6') ?? PEDIDO_IPV6_INICIAL.prefijo
  const nuevo = parametros.get('n6') ?? PEDIDO_IPV6_INICIAL.nuevo
  const cantidad = parametros.get('c6') ?? ''
  const bien =
    prefijo.length <= LARGO_RED && !ALGUN_INVISIBLE.test(prefijo) && PREFIJO_NUEVO.test(nuevo) && CANTIDAD.test(cantidad)
  return bien ? { prefijo, nuevo, cantidad } : null
}

/** Separa cada 'número:nombre'; null si alguno no tiene esa forma. */
function leerPares(valores: string[], patron: RegExp): [string, string][] | null {
  const pares = valores.map((v) => patron.exec(v))
  if (pares.includes(null)) return null
  return (pares as RegExpExecArray[]).map(([, numero, nombre]) => [numero, nombre.trim()])
}
