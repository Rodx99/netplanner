/** Nombres de interfaces Cisco: acepta abreviaturas y devuelve el nombre completo. */

// Map y no un objeto: en un objeto, 'constructor' también sería un tipo conocido.
const TIPOS = new Map([
  ['gigabitethernet', 'GigabitEthernet'],
  ['gi', 'GigabitEthernet'],
  ['g', 'GigabitEthernet'],
  ['fastethernet', 'FastEthernet'],
  ['fa', 'FastEthernet'],
  ['f', 'FastEthernet'],
  ['tengigabitethernet', 'TenGigabitEthernet'],
  ['te', 'TenGigabitEthernet'],
  ['ethernet', 'Ethernet'],
  ['eth', 'Ethernet'],
  ['e', 'Ethernet'],
  ['serial', 'Serial'],
  ['se', 'Serial'],
  ['s', 'Serial'],
  ['port-channel', 'Port-channel'],
  ['po', 'Port-channel'],
  ['loopback', 'Loopback'],
  ['lo', 'Loopback'],
  ['vlan', 'Vlan'],
])
const PATRON = /^([A-Za-z-]+) ?(\d{1,4}(?:\/\d{1,4}){0,2})$/
const CON_802_1Q = new Set(['GigabitEthernet', 'FastEthernet', 'TenGigabitEthernet', 'Ethernet', 'Port-channel'])

/** 'g0/0/1' -> 'GigabitEthernet0/0/1', o null si no es una interfaz conocida. */
export function normalizarInterfaz(texto: string): string | null {
  const partes = PATRON.exec(texto.trim())
  if (!partes) return null
  const tipo = TIPOS.get(partes[1].toLowerCase())
  return tipo ? tipo + partes[2] : null
}

/** Recibe un nombre ya normalizado. */
export function admiteTroncal(interfaz: string): boolean {
  return CON_802_1Q.has(interfaz.replace(/[\d/]+$/, ''))
}
