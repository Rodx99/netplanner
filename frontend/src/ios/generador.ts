/** Líneas de configuración Cisco IOS. El texto es el mismo que generan las plantillas de la API en Python. */

export interface Vlan {
  id: number
  nombre: string
}

export interface Subinterfaz {
  vlan: number
  descripcion: string | null
  ip: string
  mascara: string
}

export interface PoolDhcp {
  nombre: string
  red: string
  mascara: string
  gateway: string
  dns: string | null
}

const LINEA_SEGURA = /^[\x20-\x7e]*$/

/** Con `conDot1q`, para switches que también admiten ISL (3560): sin esa línea no aceptan el modo troncal. */
export function lineasVlan(vlans: readonly Vlan[], troncal: string, conDot1q: boolean): string[] {
  return [
    ...vlans.flatMap((v) => [`vlan ${v.id}`, ` name ${v.nombre}`, 'exit']),
    `interface ${troncal}`,
    ...(conDot1q ? [' switchport trunk encapsulation dot1q'] : []),
    ' switchport mode trunk',
    ' no shutdown',
    'exit',
  ]
}

export function lineasRouterOnAStick(interfaz: string, subinterfaces: readonly Subinterfaz[]): string[] {
  return [
    ...subinterfaces.flatMap((s) => [
      `interface ${interfaz}.${s.vlan}`,
      ...(s.descripcion ? [` description ${s.descripcion}`] : []),
      ` encapsulation dot1Q ${s.vlan}`,
      ` ip address ${s.ip} ${s.mascara}`,
      'exit',
    ]),
    `interface ${interfaz}`,
    ' no shutdown',
    'exit',
  ]
}

export function lineasDhcp(pools: readonly PoolDhcp[]): string[] {
  return pools.flatMap((p) => [
    `ip dhcp excluded-address ${p.gateway}`,
    `ip dhcp pool ${p.nombre}`,
    ` network ${p.red} ${p.mascara}`,
    ` default-router ${p.gateway}`,
    ...(p.dns ? [` dns-server ${p.dns}`] : []),
    'exit',
  ])
}

/**
 * Bloque listo para pegar. Empieza con `enable` porque un equipo recién abierto está en modo usuario y ahí
 * `configure terminal` falla; si ya estaba en modo privilegiado, no hace nada.
 */
export function armarConfiguracion(comentario: string, lineas: readonly string[]): string {
  const todas = [`! ${comentario}`, 'enable', 'configure terminal', ...lineas, 'end', '']
  // Segunda barrera tras limpiar los nombres: ninguna línea puede traer otra adentro ni caracteres de control.
  if (!todas.every((linea) => LINEA_SEGURA.test(linea))) {
    throw new Error('La configuración generada contiene caracteres no permitidos.')
  }
  return todas.join('\n')
}
