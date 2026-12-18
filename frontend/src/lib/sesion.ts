/** Estado de la página: lo que hay escrito, lo que está calculado y las opciones de la configuración. */
import { intentar, type Resultado } from '../dominio/errores.ts'
import { planificarVlsm, type PlanVlsm } from '../dominio/vlsm.ts'
import { OPCIONES_INICIALES, type OpcionesConfig } from '../ios/configuracion.ts'
import { crearHash, leerHash, type Ejercicio } from './enlace.ts'

export interface Sesion {
  /** Cambia al abrir otro ejercicio, para que el formulario empiece de nuevo. */
  numero: number
  /** Con el que abre la página cuando el link no trae nada. Depende del idioma. */
  ejemplo: Ejercicio
  linkDanado: boolean
  borrador: Ejercicio
  calculado: Ejercicio
  resultado: Resultado<PlanVlsm>
  opciones: OpcionesConfig
  /**
   * El ejercicio que había antes de que llegara otro por la dirección de la página. Una página que abrió NetPlanner
   * puede cambiarle esa dirección: no se puede impedir, pero así se ve y se puede volver atrás.
   */
  anterior: Sesion | null
}

export type Accion =
  | { tipo: 'abrir'; hash: string; ejemplo: Ejercicio }
  | { tipo: 'traducir'; ejemplo: Ejercicio }
  | { tipo: 'escribir'; ejercicio: Ejercicio }
  | { tipo: 'calcular'; ejercicio: Ejercicio }
  | { tipo: 'configurar'; opciones: OpcionesConfig }
  | { tipo: 'volver' }

export function sesionInicial(hash: string, ejemplo: Ejercicio, numero = 0): Sesion {
  const leido = leerHash(hash)
  const { ejercicio, opciones } =
    typeof leido === 'string' ? { ejercicio: ejemplo, opciones: OPCIONES_INICIALES } : leido
  return {
    numero,
    ejemplo,
    linkDanado: leido === 'danado',
    borrador: ejercicio,
    calculado: ejercicio,
    resultado: resolver(ejercicio),
    opciones,
    anterior: null,
  }
}

export function reducir(sesion: Sesion, accion: Accion): Sesion {
  switch (accion.tipo) {
    case 'abrir': {
      const nueva = sesionInicial(accion.hash, accion.ejemplo, sesion.numero + 1)
      const igual = !estaDesactualizada(sesion) && hashCompleto(nueva) === hashCompleto(sesion)
      // Se guarda el de la persona: si llegan varios seguidos, o el mismo escrito de otra forma, se sigue pudiendo volver.
      return { ...nueva, anterior: sesion.anterior ?? (igual ? null : { ...sesion, anterior: null }) }
    }
    case 'traducir': {
      if (accion.ejemplo === sesion.ejemplo) return sesion
      const sinTocar = hashDeLaSesion(sesion) === '' && !estaDesactualizada(sesion)
      if (!sinTocar) return { ...sesion, ejemplo: accion.ejemplo }
      return {
        ...sesionInicial('', accion.ejemplo, sesion.numero + 1),
        linkDanado: sesion.linkDanado,
        anterior: sesion.anterior,
      }
    }
    case 'escribir':
      return { ...sesion, borrador: accion.ejercicio }
    case 'calcular':
      return {
        ...sesion,
        linkDanado: false,
        borrador: accion.ejercicio,
        calculado: accion.ejercicio,
        resultado: resolver(accion.ejercicio),
        anterior: null,
      }
    case 'configurar':
      return { ...sesion, opciones: accion.opciones }
    case 'volver':
      if (sesion.anterior === null) return sesion
      // El ejemplo va en el idioma de ahora, por si se cambió mientras se veía el aviso.
      return { ...sesion.anterior, ejemplo: sesion.ejemplo, numero: sesion.numero + 1, anterior: null }
  }
}

/** El plan en pantalla ya no corresponde a lo que está escrito. */
export function estaDesactualizada({ borrador, calculado }: Sesion): boolean {
  return JSON.stringify(borrador) !== JSON.stringify(calculado)
}

/** Lo que va en la dirección de la página: vacío con el ejemplo y null si no hay plan que compartir. */
export function hashDeLaSesion(sesion: Sesion): string | null {
  const hash = hashCompleto(sesion)
  return hash === crearHash({ ejercicio: sesion.ejemplo, opciones: OPCIONES_INICIALES }) ? '' : hash
}

/** Lo que se comparte. Deja afuera las VLAN de subredes que ya no existen. */
export function hashCompleto({ calculado, resultado, opciones }: Sesion): string | null {
  if (resultado.fallo) return null
  const nombres = new Set(calculado.subredes.map((s) => s.nombre))
  const vlans = new Map([...opciones.vlans].filter(([nombre]) => nombres.has(nombre)))
  return crearHash({ ejercicio: calculado, opciones: { ...opciones, vlans } })
}

function resolver(ejercicio: Ejercicio): Resultado<PlanVlsm> {
  const requerimientos = ejercicio.subredes.map(({ nombre, hosts }) => ({ nombre, hosts: Number(hosts) }))
  return intentar(() => planificarVlsm(ejercicio.red, requerimientos))
}
