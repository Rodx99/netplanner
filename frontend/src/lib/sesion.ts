/** Estado de la página: lo que hay escrito, lo que está calculado y las opciones de la configuración. */
import { intentar, type Resultado } from '../dominio/errores.ts'
import { planificarVlsm, type PlanVlsm } from '../dominio/vlsm.ts'
import { OPCIONES_INICIALES, type OpcionesConfig } from '../ios/configuracion.ts'
import { RESPUESTA_VACIA, type Respuesta } from '../practica/corregir.ts'
import { crearHash, leerHash, type Ejercicio, type Modo } from './enlace.ts'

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
  /** Lo que escribió quien practica, en el orden del plan. Se borran con cada ejercicio nuevo. */
  respuestas: Respuesta[]
  /** Quien practica pidió ver las respuestas. */
  revelado: boolean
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
  | { tipo: 'cambiarModo'; modo: Modo }
  | { tipo: 'responder'; indice: number; respuesta: Respuesta }
  | { tipo: 'revelar' }
  /** Un ejercicio sorteado: se calcula y el formulario empieza de nuevo con él. */
  | { tipo: 'azar'; ejercicio: Ejercicio }

export function sesionInicial(hash: string, ejemplo: Ejercicio, numero = 0): Sesion {
  const leido = leerHash(hash)
  const { ejercicio, opciones, modo } =
    typeof leido === 'string' ? { ejercicio: ejemplo, opciones: OPCIONES_INICIALES, modo: 'resolver' as const } : leido
  return {
    numero,
    ejemplo,
    linkDanado: leido === 'danado',
    borrador: ejercicio,
    calculado: ejercicio,
    resultado: resolver(ejercicio),
    opciones,
    modo,
    respuestas: [],
    revelado: false,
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
      // Se guarda el de la persona: si llegan varios seguidos, se sigue pudiendo volver a él.
      return { ...nueva, anterior: sesion.anterior ?? { ...sesion, anterior: null } }
    }
    case 'traducir': {
      if (accion.ejemplo === sesion.ejemplo) return sesion
      // El modo no cuenta: practicando con el ejemplo también se traduce, y las respuestas siguen valiendo
      // porque el ejemplo tiene las mismas subredes en los dos idiomas.
      const sinTocar = hashDeLaSesion({ ...sesion, modo: 'resolver' }) === '' && !estaDesactualizada(sesion)
      if (!sinTocar) return { ...sesion, ejemplo: accion.ejemplo }
      return {
        ...sesionInicial('', accion.ejemplo, sesion.numero + 1),
        linkDanado: sesion.linkDanado,
        modo: sesion.modo,
        respuestas: sesion.respuestas,
        revelado: sesion.revelado,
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
        anterior: null,
      }
    }
    case 'azar':
      return {
        ...reducir(sesion, { tipo: 'calcular', ejercicio: accion.ejercicio }),
        numero: sesion.numero + 1,
        respuestas: [],
        revelado: false,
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
  return hash === crearHash({ ejercicio: sesion.ejemplo, opciones: OPCIONES_INICIALES, modo: 'resolver' }) ? '' : hash
}

/** Lo que se comparte. Deja afuera las VLAN de subredes que ya no existen. */
export function hashCompleto({ calculado, resultado, opciones, modo }: Sesion): string | null {
  if (resultado.fallo) return null
  const nombres = new Set(calculado.subredes.map((s) => s.nombre))
  const vlans = new Map([...opciones.vlans].filter(([nombre]) => nombres.has(nombre)))
  return crearHash({ ejercicio: calculado, opciones: { ...opciones, vlans }, modo })
}

function resolver(ejercicio: Ejercicio): Resultado<PlanVlsm> {
  const requerimientos = ejercicio.subredes.map(({ nombre, hosts }) => ({ nombre, hosts: Number(hosts) }))
  return intentar(() => planificarVlsm(ejercicio.red, requerimientos))
}
