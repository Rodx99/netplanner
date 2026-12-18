/** OSPF de área única para el router, con el mismo texto que la plantilla ospf.j2 de la API. */
import { ErrorDeDominio } from '../dominio/errores.ts'
import { normalizarSubinterfaz } from '../dominio/interfaces.ts'
import { parsearDireccion, parsearRed } from '../dominio/ipv4.ts'
import type { SubredAsignada } from '../dominio/vlsm.ts'
import { enteroAIp, tamanoBloque } from '../lib/ip.ts'
import { subinterfacesLan, type Bloque, type Consejo, type OpcionesConfig } from './configuracion.ts'
import { armarConfiguracion } from './generador.ts'

export interface RedOspf {
  /** Red o IP de una interfaz con prefijo: se anuncia la red completa. */
  red: string
  area: number
}

export interface ConfigOspf {
  proceso: number
  routerId: string
  redes: RedOspf[]
  pasivas: string[]
  /** En Mbps, para enlaces de 1 Gbps o más. */
  anchoBandaReferencia: number | null
  rutaPorDefecto: boolean
}

/** Lo que elige la persona en la pestaña OSPF, tal como lo escribió. */
export interface OpcionesOspf {
  routerId: string
  proceso: string
  pasivas: boolean
  rutaPorDefecto: boolean
}

export const OPCIONES_OSPF_INICIALES: OpcionesOspf = {
  routerId: '1.1.1.1',
  proceso: '1',
  pasivas: true,
  rutaPorDefecto: false,
}

const PROCESO_MAXIMO = 65535

/** Desde el plan: todas las subredes en el área 0 y, si se pide, las subinterfaces LAN como pasivas. */
export function configurarOspf(
  subredes: readonly SubredAsignada[],
  opciones: OpcionesConfig,
  ospf: OpcionesOspf,
  comentario: string,
): Bloque {
  const proceso = ospf.proceso.trim()
  return generarOspf(
    {
      proceso: /^\d{1,5}$/.test(proceso) ? Number(proceso) : Number.NaN,
      routerId: ospf.routerId,
      redes: subredes.map((s) => ({ red: `${s.red}/${s.prefijo}`, area: 0 })),
      pasivas: ospf.pasivas ? subinterfacesLan(subredes, opciones) : [],
      anchoBandaReferencia: null,
      rutaPorDefecto: ospf.rutaPorDefecto,
    },
    comentario,
  )
}

export function generarOspf(c: ConfigOspf, comentario: string): Bloque {
  if (!Number.isInteger(c.proceso) || c.proceso < 1 || c.proceso > PROCESO_MAXIMO) {
    throw new ErrorDeDominio({ codigo: 'ospf-proceso-invalido' })
  }
  const routerId = leerRouterId(c.routerId)
  const pasivas = leerPasivas(c.pasivas)
  const redes = c.redes.map(({ red, area }) => ({ ...parsearRed(red), area }))
  sinSolapamientos(redes)

  const lineas = [
    `router ospf ${c.proceso}`,
    ` router-id ${routerId}`,
    ...(c.anchoBandaReferencia ? [` auto-cost reference-bandwidth ${c.anchoBandaReferencia}`] : []),
    ...redes.map((r) => ` network ${enteroAIp(r.inicio)} ${enteroAIp(tamanoBloque(r.prefijo) - 1)} area ${r.area}`),
    ...pasivas.map((i) => ` passive-interface ${i}`),
    ...(c.rutaPorDefecto ? [' default-information originate'] : []),
    'exit',
  ]
  return { texto: armarConfiguracion(comentario, lineas), consejos: consejos(c, pasivas) }
}

function leerRouterId(texto: string): string {
  const limpio = texto.trim()
  const direccion = parsearDireccion(limpio)
  if (direccion === null) throw new ErrorDeDominio({ codigo: 'router-id-invalido', texto: limpio })
  if (direccion === 0) throw new ErrorDeDominio({ codigo: 'router-id-cero' })
  return enteroAIp(direccion)
}

function leerPasivas(textos: readonly string[]): string[] {
  const vistas = new Set<string>()
  return textos.map((texto) => {
    const interfaz = normalizarSubinterfaz(texto)
    if (interfaz === null) throw new ErrorDeDominio({ codigo: 'pasiva-invalida', texto: texto.trim() })
    if (vistas.has(interfaz)) throw new ErrorDeDominio({ codigo: 'pasiva-repetida', interfaz })
    vistas.add(interfaz)
    return interfaz
  })
}

function sinSolapamientos(redes: readonly { inicio: number; prefijo: number }[]): void {
  redes.forEach((a, i) => {
    for (const b of redes.slice(i + 1)) {
      if (a.inicio < b.inicio + tamanoBloque(b.prefijo) && b.inicio < a.inicio + tamanoBloque(a.prefijo)) {
        throw new ErrorDeDominio({ codigo: 'redes-solapadas', una: cidr(a), otra: cidr(b) })
      }
    }
  })
}

function cidr({ inicio, prefijo }: { inicio: number; prefijo: number }): string {
  return `${enteroAIp(inicio)}/${prefijo}`
}

/** Los mismos avisos que la API, en su orden, más uno propio de la página. */
function consejos(c: ConfigOspf, pasivas: readonly string[]): Consejo[] {
  const areas = [...new Set(c.redes.map((r) => r.area))].sort((a, b) => a - b)
  return [
    ...(areas.length > 1 ? [{ codigo: 'ospf-varias-areas', areas } as const] : []),
    ...(areas.length === 1 && areas[0] !== 0 ? [{ codigo: 'ospf-area-no-cero' } as const] : []),
    ...(c.anchoBandaReferencia ? [{ codigo: 'ospf-ancho-de-banda' } as const] : []),
    ...(pasivas.length === 0 ? [{ codigo: 'ospf-sin-pasivas' } as const] : []),
  ]
}
