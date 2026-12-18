/**
 * Resuelve ejercicios con el mismo código que usa la página. Lo llama tests/paridad para comparar cada
 * resultado con el de la API: entra una lista de casos en JSON y sale la lista de resultados.
 */
import { readFileSync } from 'node:fs'
import { intentar } from '../src/dominio/errores.ts'
import { planificarVlsm, type Requerimiento } from '../src/dominio/vlsm.ts'
import { generarAcl, type ConfigAcl } from '../src/ios/acl.ts'
import { configurar } from '../src/ios/configuracion.ts'
import { generarOspf, type ConfigOspf } from '../src/ios/ospf.ts'

const COMENTARIO = 'Generado por NetPlanner'

interface CasoOspf {
  tipo: 'ospf'
  ospf: ConfigOspf
}

interface CasoAcl {
  tipo: 'acl'
  acl: ConfigAcl
}

interface Caso {
  tipo?: undefined
  red: string
  requerimientos: Requerimiento[]
  opciones: { router: string; troncal: string; dns: string; vlans: Record<string, string>; dot1q: boolean }
}

function resolver({ red, requerimientos, opciones }: Caso) {
  const { valor: plan, fallo } = intentar(() => planificarVlsm(red, requerimientos))
  if (fallo) {
    const cuanto = fallo.codigo === 'no-alcanza' ? { necesarias: fallo.necesarias, disponibles: fallo.disponibles } : {}
    return { plan: { fallo: fallo.codigo, ...cuanto }, config: null }
  }

  const vlans = new Map(Object.entries(opciones.vlans))
  const config = intentar(() => configurar(plan.subredes, { ...opciones, vlans }, COMENTARIO))
  return { plan, config: config.fallo ? { fallo: config.fallo.codigo } : config.valor }
}

function resolverOspf({ ospf }: CasoOspf) {
  const config = intentar(() => generarOspf(ospf, COMENTARIO))
  return { config: config.fallo ? { fallo: config.fallo.codigo } : config.valor }
}

function resolverAcl({ acl }: CasoAcl) {
  const config = intentar(() => generarAcl(acl, COMENTARIO))
  return { config: config.fallo ? { fallo: config.fallo.codigo } : config.valor }
}

function resolverCaso(caso: Caso | CasoOspf | CasoAcl) {
  if (caso.tipo === 'ospf') return resolverOspf(caso)
  if (caso.tipo === 'acl') return resolverAcl(caso)
  return resolver(caso)
}

const casos = JSON.parse(readFileSync(0, 'utf8')) as (Caso | CasoOspf | CasoAcl)[]
process.stdout.write(JSON.stringify(casos.map(resolverCaso)))
