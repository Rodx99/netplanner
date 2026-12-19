/** Estado de la página: lo que hay escrito, lo que está calculado y las opciones de la configuración. */
import { intentar, type Resultado } from '../dominio/errores.ts'
import { planificarVlsm, type PlanVlsm } from '../dominio/vlsm.ts'
import { OPCIONES_INICIALES, type OpcionesConfig } from '../ios/configuracion.ts'
import { RESPUESTA_VACIA, type Respuesta } from '../practica/corregir.ts'
import { crearHash, leerHash, PEDIDO_IPV6_INICIAL, type Ejercicio, type Herramienta, type Modo, type PedidoIpv6 } from './enlace.ts'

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
  modo: Modo
  herramienta: Herramienta
  /** Lo escrito en la sección IPv6. Sigue ahí al pasar a IPv4 y volver. */
  ipv6: PedidoIpv6
  /** Lo que escribió quien practica, en el orden del plan. Se borran con cada ejercicio nuevo. */
  respuestas: Respuesta[]
  /** Quien practica pidió ver las respuestas. */
  revelado: boolean
  /** Lo que había escrito al tocar "Comprobar". Sigue al pasar a Resolver y volver, y al traducir. */
  comprobacion: Comprobacion | null
  /**
   * El ejercicio que había antes de que llegara otro por la dirección de la página. Una página que abrió NetPlanner
   * puede cambiarle esa dirección: no se puede impedir, pero así se ve y se puede volver atrás.
   */
  anterior: Sesion | null
}

export interface Comprobacion {
  respuestas: Respuesta[]
  /** Cuenta las veces que se comprobó, para avisar de nuevo aunque el resultado sea el mismo. */
  vez: number
}

export type Accion =
  | { tipo: 'abrir'; hash: string; ejemplo: Ejercicio }
  | { tipo: 'traducir'; ejemplo: Ejercicio }
  | { tipo: 'escribir'; ejercicio: Ejercicio }
  | { tipo: 'calcular'; ejercicio: Ejercicio }
  | { tipo: 'configurar'; opciones: OpcionesConfig }
  | { tipo: 'volver' }
  | { tipo: 'cambiarModo'; modo: Modo }
  | { tipo: 'responder'; indice: number; respuesta: Respuesta }
  | { tipo: 'revelar' }
  | { tipo: 'comprobar' }
  /** Un ejercicio sorteado: se calcula y el formulario empieza de nuevo con él. */
  | { tipo: 'azar'; ejercicio: Ejercicio }
  | { tipo: 'elegirHerramienta'; herramienta: Herramienta }
  | { tipo: 'pedirIpv6'; pedido: PedidoIpv6 }

export function sesionInicial(hash: string, ejemplo: Ejercicio, numero = 0): Sesion {
  const leido = leerHash(hash)
  const { opciones, modo } = typeof leido === 'string' ? { opciones: OPCIONES_INICIALES, modo: 'resolver' as const } : leido
  // Un link de IPv6 sin ejercicio de IPv4 abre con el ejemplo detrás.
  const ejercicio = (typeof leido === 'string' ? null : leido.ejercicio) ?? ejemplo
  const herramienta = (typeof leido === 'string' ? undefined : leido.herramienta) ?? 'ipv4'
  const ipv6 = (typeof leido === 'string' ? undefined : leido.ipv6) ?? PEDIDO_IPV6_INICIAL
  return {
    numero,
    ejemplo,
    linkDanado: leido === 'danado',
    borrador: ejercicio,
    calculado: ejercicio,
    resultado: resolver(ejercicio),
    opciones,
    modo,
    herramienta,
    ipv6,
    respuestas: [],
    revelado: false,
    comprobacion: null,
    anterior: null,
  }
}

export function reducir(sesion: Sesion, accion: Accion): Sesion {
  switch (accion.tipo) {
    case 'abrir': {
      const nueva = sesionInicial(accion.hash, accion.ejemplo, sesion.numero + 1)
      const hash = hashCompleto(nueva)
      // Dos ejercicios que no se pueden resolver no tienen link: no se sabe si son el mismo.
      const igual = hash !== null && !estaDesactualizada(sesion) && hash === hashCompleto(sesion)
      // El mismo ejercicio, aunque venga escrito de otra forma: no se pierde nada, ni las respuestas.
      if (igual) return { ...sesion, linkDanado: nueva.linkDanado }
      // Se guarda el de la persona: si llegan varios seguidos, se sigue pudiendo volver a él. Si respondió el que
      // llegó por un link, ese también es suyo: se guarda con el anterior, para volver a uno y después al otro.
      const propia = sesion.anterior === null || conRespuestas(sesion)
      return { ...nueva, anterior: propia ? sesion : sesion.anterior }
    }
    case 'traducir': {
      if (accion.ejemplo === sesion.ejemplo) return sesion
      // El modo no cuenta: practicando con el ejemplo también se traduce, y las respuestas siguen valiendo
      // porque el ejemplo tiene las mismas subredes en los dos idiomas.
      const sinTocar =
        hashDeLaSesion({ ...sesion, modo: 'resolver', herramienta: 'ipv4' }) === '' && !estaDesactualizada(sesion)
      if (!sinTocar) return { ...sesion, ejemplo: accion.ejemplo }
      return {
        ...sesionInicial('', accion.ejemplo, sesion.numero + 1),
        linkDanado: sesion.linkDanado,
        modo: sesion.modo,
        herramienta: sesion.herramienta,
        ipv6: sesion.ipv6,
        respuestas: sesion.respuestas,
        revelado: sesion.revelado,
        comprobacion: sesion.comprobacion,
        anterior: sesion.anterior,
      }
    }
    case 'escribir':
      return { ...sesion, borrador: accion.ejercicio }
    case 'calcular': {
      // Calcular otra vez lo mismo (por ejemplo, con Enter en el formulario) no borra lo que se estaba practicando.
      const mismo = JSON.stringify(accion.ejercicio) === JSON.stringify(sesion.calculado)
      return {
        ...sesion,
        linkDanado: false,
        borrador: accion.ejercicio,
        calculado: accion.ejercicio,
        resultado: resolver(accion.ejercicio),
        respuestas: mismo ? sesion.respuestas : [],
        revelado: mismo && sesion.revelado,
        comprobacion: mismo ? sesion.comprobacion : null,
        anterior: null,
      }
    }
    case 'azar':
      return {
        ...reducir(sesion, { tipo: 'calcular', ejercicio: accion.ejercicio }),
        numero: sesion.numero + 1,
        respuestas: [],
        revelado: false,
        comprobacion: null,
      }
    case 'cambiarModo':
      return { ...sesion, modo: accion.modo }
    case 'responder': {
      const respuestas = Array.from({ length: Math.max(sesion.respuestas.length, accion.indice + 1) }, (_, i) =>
        i === accion.indice ? accion.respuesta : (sesion.respuestas[i] ?? RESPUESTA_VACIA),
      )
      return { ...sesion, respuestas }
    }
    case 'revelar':
      return { ...sesion, revelado: true }
    case 'comprobar':
      return { ...sesion, comprobacion: { respuestas: sesion.respuestas, vez: (sesion.comprobacion?.vez ?? 0) + 1 } }
    case 'configurar':
      return { ...sesion, opciones: accion.opciones }
    case 'elegirHerramienta':
      return { ...sesion, herramienta: accion.herramienta }
    case 'pedirIpv6':
      return { ...sesion, ipv6: accion.pedido }
    case 'volver':
      if (sesion.anterior === null) return sesion
      // El ejemplo va en el idioma de ahora, por si se cambió mientras se veía el aviso. Si el anterior también
      // llegó por un link, conserva el suyo y el aviso sigue.
      return { ...sesion.anterior, ejemplo: sesion.ejemplo, numero: sesion.numero + 1 }
  }
}

/** Quien practica escribió algo en este ejercicio. */
function conRespuestas({ respuestas }: Sesion): boolean {
  return respuestas.some((respuesta) => Object.values(respuesta).some((texto) => texto.trim() !== ''))
}

/** El plan en pantalla ya no corresponde a lo que está escrito. */
export function estaDesactualizada({ borrador, calculado }: Sesion): boolean {
  return JSON.stringify(borrador) !== JSON.stringify(calculado)
}

/** Lo que va en la dirección de la página: vacío con el ejemplo y null si no hay plan que compartir. */
export function hashDeLaSesion(sesion: Sesion): string | null {
  const hash = hashCompleto(sesion)
  return hash === crearHash({ ejercicio: sesion.ejemplo, opciones: OPCIONES_INICIALES, modo: 'resolver' }) ? '' : hash
}

/**
 * Lo que se comparte. Deja afuera las VLAN de subredes que ya no existen. En IPv6, el ejercicio de IPv4 va solo si
 * la persona lo cambió y se puede resolver.
 */
export function hashCompleto({ calculado, ejemplo, resultado, opciones, modo, herramienta, ipv6 }: Sesion): string | null {
  const enIpv6 = herramienta === 'ipv6'
  if (resultado.fallo && !enIpv6) return null
  const nombres = new Set(calculado.subredes.map((s) => s.nombre))
  const vlans = new Map([...opciones.vlans].filter(([nombre]) => nombres.has(nombre)))
  // Por contenido: calcular de nuevo el ejemplo sin cambiarlo lo deja como otro objeto con lo mismo.
  const conIpv4 = !enIpv6 || (JSON.stringify(calculado) !== JSON.stringify(ejemplo) && !resultado.fallo)
  return crearHash({ ejercicio: conIpv4 ? calculado : null, opciones: { ...opciones, vlans }, modo, herramienta, ipv6 })
}

function resolver(ejercicio: Ejercicio): Resultado<PlanVlsm> {
  const requerimientos = ejercicio.subredes.map(({ nombre, hosts }) => ({ nombre, hosts: Number(hosts) }))
  return intentar(() => planificarVlsm(ejercicio.red, requerimientos))
}
