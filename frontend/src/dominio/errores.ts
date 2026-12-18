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
  | { codigo: 'acl-nombre-invalido'; texto: string }
  | { codigo: 'acl-sin-reglas' }
  | { codigo: 'acl-puerto-invalido'; regla: number }
  | { codigo: 'acl-comentario-invalido'; regla: number }
  | { codigo: 'acl-interfaz-invalida'; texto: string }
  | { codigo: 'acl-numero-fuera-de-rango'; tipo: TipoAcl }
  | { codigo: 'acl-direccion-invalida'; regla: number; texto: string }
  | { codigo: 'acl-bits-de-host'; regla: number; texto: string; red: string }
  | { codigo: 'acl-estandar-solo-origen'; regla: number }
  | { codigo: 'acl-sin-destino'; regla: number }
  | { codigo: 'acl-hasta-sin-puerto'; regla: number }
  | { codigo: 'acl-puerto-sin-tcp-udp'; regla: number }
  | { codigo: 'acl-puertos-invertidos'; regla: number; desde: number; hasta: number }
  | { codigo: 'ipv6-sin-prefijo'; texto: string }
  | { codigo: 'ipv6-invalida'; texto: string }
  /** `desde` es el primer prefijo nuevo válido; 129 si el prefijo ya es un /128. */
  | { codigo: 'ipv6-nuevo-prefijo'; desde: number }
  | { codigo: 'ipv6-cantidad' }

/** Una ACL estándar filtra solo por origen; una extendida, por protocolo, origen, destino y puerto. */
export type TipoAcl = 'estandar' | 'extendida'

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
