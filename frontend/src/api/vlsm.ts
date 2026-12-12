/** Tipos de POST /api/v1/vlsm; reflejan los esquemas de la API (ver /openapi.json). */

export interface RequerimientoHosts {
  nombre: string
  hosts: number
}

export interface VlsmRequest {
  red: string
  requerimientos: RequerimientoHosts[]
}

export interface SubredAsignada {
  nombre: string
  hosts_solicitados: number
  hosts_utiles: number
  red: string
  prefijo: number
  mascara: string
  primer_host: string
  ultimo_host: string
  broadcast: string
}

export interface PlanVlsm {
  red: string
  subredes: SubredAsignada[]
  direcciones_usadas: number
  direcciones_libres: number
  porcentaje_uso: number
  espacio_libre: string[]
}

interface ErrorDeCampo {
  campo: string
  mensaje: string
}

interface Problema {
  title?: string
  detail?: string
  errores?: ErrorDeCampo[]
}

/** Error de la API ya traducido a mensajes para mostrar. */
export class ErrorDeApi extends Error {
  readonly detalles: string[]

  constructor(mensaje: string, detalles: string[] = []) {
    super(mensaje)
    this.name = 'ErrorDeApi'
    this.detalles = detalles
  }
}

const NOMBRES_DE_CAMPO: Record<string, string> = {
  red: 'Red',
  requerimientos: 'Subredes',
  nombre: 'Nombre',
  hosts: 'Hosts',
}

/** 'requerimientos.2.hosts' -> 'Subred 3 · Hosts' */
export function describirCampo(campo: string): string {
  const partes = campo.split('.')
  if (partes[0] === 'requerimientos' && partes.length === 3) {
    return `Subred ${Number(partes[1]) + 1} · ${NOMBRES_DE_CAMPO[partes[2]] ?? partes[2]}`
  }
  return NOMBRES_DE_CAMPO[partes[0]] ?? campo
}

async function leerProblema(respuesta: Response): Promise<ErrorDeApi> {
  let problema: Problema = {}
  try {
    problema = (await respuesta.json()) as Problema
  } catch {
    // Respuesta sin JSON (por ejemplo un proxy caído): se usa el mensaje genérico.
  }
  const detalles = (problema.errores ?? []).map((e) => `${describirCampo(e.campo)}: ${e.mensaje}`)
  const mensaje = problema.detail ?? `La API respondió ${respuesta.status}.`
  return new ErrorDeApi(mensaje, detalles)
}

export async function calcularVlsm(peticion: VlsmRequest, signal?: AbortSignal): Promise<PlanVlsm> {
  let respuesta: Response
  try {
    respuesta = await fetch('/api/v1/vlsm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(peticion),
      signal,
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ErrorDeApi('No se pudo conectar con la API. ¿Está corriendo?')
  }
  if (!respuesta.ok) throw await leerProblema(respuesta)
  return (await respuesta.json()) as PlanVlsm
}
