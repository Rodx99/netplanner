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

export interface Compartido {
  ejercicio: Ejercicio
  opciones: OpcionesConfig
  modo: Modo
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

/** Para lo que se escribe en el formulario: así lo que se ve es lo que se comparte. */
export function quitarInvisibles(texto: string): string {
  return texto.replace(TODOS_LOS_INVISIBLES, '')
}

/** '#red=192.168.10.0/24&s=100:TI&s=50:Ventas'. Las opciones viajan solo si cambiaron. */
export function crearHash({ ejercicio, opciones, modo }: Compartido): string {
  const parametros = new URLSearchParams([
    ['red', ejercicio.red],
    ...ejercicio.subredes.map((s) => ['s', `${s.hosts}:${s.nombre}`]),
    ...Array.from(opciones.vlans, ([nombre, vlan]) => ['v', `${vlan}:${nombre}`]),
    ...OPCIONES_DE_TEXTO.filter((o) => opciones[o] !== OPCIONES_INICIALES[o]).map((o) => [o, opciones[o]]),
    ...(opciones.dot1q ? [['enc', '1']] : []),
    ...(modo === 'practicar' ? [['modo', 'practica']] : []),
  ])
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

  const bien =
    red !== '' &&
    red.length <= LARGO_RED &&
    subredes !== null &&
    subredes.length > 0 &&
    subredes.length <= SUBREDES_MAXIMAS &&
    subredes.every(([, nombre]) => nombre !== '') &&
    vlans !== null &&
    vlans.length <= SUBREDES_MAXIMAS &&
    [router, troncal, dns].every((o) => o.length <= LARGO_OPCION) &&
    (enc === null || enc === '1') &&
    (modo === null || modo === 'practica')
  if (!bien) return 'danado'

  return {
    ejercicio: { red, subredes: subredes.map(([hosts, nombre]) => ({ nombre, hosts })) },
    opciones: { router, troncal, dns, vlans: new Map(vlans.map(([vlan, nombre]) => [nombre, vlan])), dot1q: enc === '1' },
    modo: modo === 'practica' ? 'practicar' : 'resolver',
  }
}

/** Separa cada 'número:nombre'; null si alguno no tiene esa forma. */
function leerPares(valores: string[], patron: RegExp): [string, string][] | null {
  const pares = valores.map((v) => patron.exec(v))
  if (pares.includes(null)) return null
  return (pares as RegExpExecArray[]).map(([, numero, nombre]) => [numero, nombre.trim()])
}
