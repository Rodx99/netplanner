/** Motivo por el que no se puede resolver un ejercicio. El texto lo pone la capa de idiomas. */
export type Fallo =
  | { codigo: 'red-sin-prefijo'; texto: string }
  | { codigo: 'red-invalida'; texto: string }
  | { codigo: 'sin-subredes' }
  | { codigo: 'sin-nombre'; posicion: number }
  | { codigo: 'hosts-invalidos'; nombre: string }
  | { codigo: 'nombre-repetido'; nombre: string }
  /** `prefijo` es la red más chica donde entraría el plan, o null si no entra ni en todo IPv4. */
  | { codigo: 'no-alcanza'; red: string; necesarias: number; disponibles: number; prefijo: number | null }
  | { codigo: 'interfaz-invalida'; campo: CampoInterfaz; texto: string }
  | { codigo: 'interfaz-no-ethernet'; campo: CampoInterfaz; interfaz: string }
  | { codigo: 'dns-invalido'; texto: string }
  | { codigo: 'vlan-invalida'; nombre: string }
  | { codigo: 'vlan-reservada'; nombre: string; id: number }
  | { codigo: 'vlan-repetida'; nombre: string; otra: string; id: number }
  | { codigo: 'router-id-invalido'; texto: string }
  | { codigo: 'router-id-cero' }
  | { codigo: 'ospf-proceso-invalido' }
  | { codigo: 'pasiva-invalida'; texto: string }
  | { codigo: 'pasiva-repetida'; interfaz: string }
  | { codigo: 'redes-solapadas'; una: string; otra: string }

/** `router` es la interfaz con las subinterfaces y `troncal`, el puerto del switch que va hacia ella. */
export type CampoInterfaz = 'router' | 'troncal'

export class ErrorDeDominio extends Error {
  readonly fallo: Fallo

  constructor(fallo: Fallo) {
    super(fallo.codigo)
    this.name = 'ErrorDeDominio'
    this.fallo = fallo
  }
}

/** Un cálculo que salió bien o el motivo por el que no se pudo. */
export type Resultado<T> = { valor: T; fallo: null } | { valor: null; fallo: Fallo }

/** Solo atrapa los rechazos previstos: un error de programación sigue su camino. */
export function intentar<T>(accion: () => T): Resultado<T> {
  try {
    return { valor: accion(), fallo: null }
  } catch (e) {
    if (e instanceof ErrorDeDominio) return { valor: null, fallo: e.fallo }
    throw e
  }
}
