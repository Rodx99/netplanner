/** Del plan VLSM a la configuración del router y del switch, con los consejos que le corresponden. */
import { ErrorDeDominio, type CampoInterfaz, type TipoAcl } from '../dominio/errores.ts'
import { admiteTroncal, normalizarInterfaz } from '../dominio/interfaces.ts'
import { parsearDireccion } from '../dominio/ipv4.ts'
import type { SubredAsignada } from '../dominio/vlsm.ts'
import { armarConfiguracion, lineasDhcp, lineasRouterOnAStick, lineasVlan } from './generador.ts'
import { descripcionIos, nombresIos } from './nombres.ts'

/** Lo que elige la persona, tal como lo escribió. `vlans` va por nombre de subred y solo trae los cambios. */
export interface OpcionesConfig {
  router: string
  troncal: string
  dns: string
  vlans: ReadonlyMap<string, string>
  /** El switch también admite ISL (3560) y necesita que se le diga que use 802.1Q. */
  dot1q: boolean
}

export const OPCIONES_INICIALES: OpcionesConfig = {
  router: 'GigabitEthernet0/0/0',
  troncal: 'GigabitEthernet0/1',
  dns: '',
  vlans: new Map(),
  dot1q: false,
}

export interface FilaVlan {
  subred: SubredAsignada
  /** Posición en el plan, que es la que define su color. */
  indice: number
  valor: string
}

export interface Enlace {
  nombre: string
  primera: string
  segunda: string
  mascara: string
}

export type Consejo =
  | { codigo: 'subred-llena'; nombre: string; hosts: number }
  | { codigo: 'conectar'; router: string; troncal: string }
  | { codigo: 'sin-dns' }
  | { codigo: 'puertos-de-acceso'; vlan: number; nombre: string }
  | { codigo: 'nativa-uno' }
  | { codigo: 'isl' }
  | { codigo: 'dot1q' }
  | { codigo: 'vlan-extendida' }
  | { codigo: 'ospf-varias-areas'; areas: number[] }
  | { codigo: 'ospf-area-no-cero' }
  | { codigo: 'ospf-ancho-de-banda' }
  | { codigo: 'ospf-sin-pasivas' }
  | { codigo: 'acl-regla-tapada'; regla: number; por: number }
  | { codigo: 'acl-solo-deny' }
  | { codigo: 'acl-ubicacion'; tipo: TipoAcl }

export interface Bloque {
  texto: string
  consejos: Consejo[]
}

export interface Configuracion {
  router: Bloque
  switch: Bloque
}

const HOSTS_DE_UN_ENLACE = 2
const PASO_ENTRE_VLANS = 10
const VLAN_MAXIMA = 4094
// Desde acá, un switch en modo VTP servidor (el de fábrica) no las crea.
const PRIMERA_VLAN_EXTENDIDA = 1006

/** Las subredes que pasan a ser VLAN, con el número que les toca o el que eligió la persona. */
export function filasVlan(
  subredes: readonly SubredAsignada[],
  cambios: ReadonlyMap<string, string>,
): FilaVlan[] {
  return subredes
    .map((subred, indice) => ({ subred, indice }))
    .filter(({ subred }) => !esEnlace(subred))
    .map((fila, i) => ({ ...fila, valor: cambios.get(fila.subred.nombre) ?? String((i + 1) * PASO_ENTRE_VLANS) }))
}

/** Las subredes de hasta 2 hosts se toman como enlace entre routers: una dirección para cada uno. */
export function enlacesDe(subredes: readonly SubredAsignada[]): Enlace[] {
  return subredes
    .filter(esEnlace)
    .map((s) => ({ nombre: s.nombre, primera: s.primer_host, segunda: s.ultimo_host, mascara: s.mascara }))
}

/** Devuelve null si todas las subredes son enlaces: no hay VLAN que configurar. */
export function configurar(
  subredes: readonly SubredAsignada[],
  opciones: OpcionesConfig,
  comentario: string,
): Configuracion | null {
  const filas = filasVlan(subredes, opciones.vlans)
  if (filas.length === 0) return null

  const router = leerInterfaz('router', opciones.router)
  const troncal = leerInterfaz('troncal', opciones.troncal)
  const dns = leerDns(opciones.dns)
  const ids = leerVlans(filas)
  const nombres = nombresIos(filas.map(({ subred }, i) => ({ id: ids[i], nombre: subred.nombre })))
  const redes = filas.map(({ subred }, i) => ({ subred, id: ids[i], nombre: nombres[i] }))

  return {
    router: {
      texto: armarConfiguracion(comentario, [
        ...lineasRouterOnAStick(
          router,
          redes.map(({ subred, id }) => ({
            vlan: id,
            descripcion: descripcionIos(subred.nombre),
            ip: subred.primer_host,
            mascara: subred.mascara,
          })),
        ),
        ...lineasDhcp(
          redes.map(({ subred, nombre }) => ({
            nombre,
            red: subred.red,
            mascara: subred.mascara,
            gateway: subred.primer_host,
            dns,
          })),
        ),
      ]),
      consejos: [
        ...redes
          .filter(({ subred }) => subred.hosts_solicitados === subred.hosts_utiles)
          .map(({ subred }): Consejo => ({ codigo: 'subred-llena', nombre: subred.nombre, hosts: subred.hosts_utiles })),
        { codigo: 'conectar', router, troncal },
        ...(dns ? [] : [{ codigo: 'sin-dns' } as const]),
      ],
    },
    switch: {
      texto: armarConfiguracion(comentario, lineasVlan(redes, troncal, opciones.dot1q)),
      consejos: [
        ...(ids.some((id) => id >= PRIMERA_VLAN_EXTENDIDA) ? [{ codigo: 'vlan-extendida' } as const] : []),
        { codigo: 'puertos-de-acceso', vlan: redes[0].id, nombre: redes[0].subred.nombre },
        { codigo: 'nativa-uno' },
        opciones.dot1q ? ({ codigo: 'dot1q' } as const) : ({ codigo: 'isl' } as const),
      ],
    },
  }
}

/** Las subinterfaces del router que dan a cada LAN, con el número de VLAN que les toca. */
export function subinterfacesLan(subredes: readonly SubredAsignada[], opciones: OpcionesConfig): string[] {
  const filas = filasVlan(subredes, opciones.vlans)
  if (filas.length === 0) return []
  const router = leerInterfaz('router', opciones.router)
  return leerVlans(filas).map((id) => `${router}.${id}`)
}

function esEnlace(subred: SubredAsignada): boolean {
  return subred.hosts_solicitados <= HOSTS_DE_UN_ENLACE
}

function leerInterfaz(campo: CampoInterfaz, texto: string): string {
  const interfaz = normalizarInterfaz(texto)
  if (interfaz === null) throw new ErrorDeDominio({ codigo: 'interfaz-invalida', campo, texto: texto.trim() })
  if (!admiteTroncal(interfaz)) throw new ErrorDeDominio({ codigo: 'interfaz-no-ethernet', campo, interfaz })
  return interfaz
}

function leerDns(texto: string): string | null {
  const limpio = texto.trim()
  if (limpio === '') return null
  if (parsearDireccion(limpio) === null) throw new ErrorDeDominio({ codigo: 'dns-invalido', texto: limpio })
  return limpio
}

function leerVlans(filas: readonly FilaVlan[]): number[] {
  const duenos = new Map<number, string>()
  return filas.map(({ subred: { nombre }, valor }) => {
    const id = leerNumeroDeVlan(nombre, valor)
    const otra = duenos.get(id)
    if (otra !== undefined) throw new ErrorDeDominio({ codigo: 'vlan-repetida', nombre, otra, id })
    duenos.set(id, nombre)
    return id
  })
}

function leerNumeroDeVlan(nombre: string, valor: string): number {
  const id = /^\d{1,4}$/.test(valor.trim()) ? Number(valor) : 0
  if (id < 1 || id > VLAN_MAXIMA) throw new ErrorDeDominio({ codigo: 'vlan-invalida', nombre })
  // La 1 viene creada en todo switch; de la 1002 a la 1005 son de Token Ring y FDDI.
  if (id === 1 || (id >= 1002 && id <= 1005)) throw new ErrorDeDominio({ codigo: 'vlan-reservada', nombre, id })
  return id
}
