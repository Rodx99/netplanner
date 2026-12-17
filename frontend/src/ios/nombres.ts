/**
 * De los nombres que escribe una persona a los que acepta Cisco IOS: una sola palabra, sin acentos.
 * Es también la primera barrera contra comandos colados: un salto de línea en un nombre sería una orden más.
 */
const LARGO_NOMBRE = 32
const LARGO_DESCRIPCION = 80

interface ConNombre {
  id: number
  nombre: string
}

/** Un nombre válido por VLAN, sin repetidos. El switch y el DHCP no aceptan dos iguales. */
export function nombresIos(vlans: readonly ConNombre[]): string[] {
  const usados = new Set<string>()
  return vlans.map(({ id, nombre }) => {
    const base = limpiarNombre(nombre) || `VLAN-${id}`
    let candidato = base
    for (let n = 2; usados.has(candidato.toLowerCase()); n++) {
      const sufijo = `-${n}`
      candidato = base.slice(0, LARGO_NOMBRE - sufijo.length) + sufijo
    }
    usados.add(candidato.toLowerCase())
    return candidato
  })
}

/** Conserva los espacios, que una descripción sí admite. Null si no queda nada que escribir. */
export function descripcionIos(texto: string): string | null {
  const limpia = sinAcentos(texto)
    .replace(/[^A-Za-z0-9_.,:()/+-]+/g, ' ')
    .replace(/^[^A-Za-z0-9]+/, '')
    .slice(0, LARGO_DESCRIPCION)
    .trimEnd()
  return limpia || null
}

function limpiarNombre(texto: string): string {
  return sinAcentos(texto)
    .replace(/[^A-Za-z0-9_.-]+/g, '-')
    .replace(/^[^A-Za-z0-9]+/, '')
    .slice(0, LARGO_NOMBRE)
    .replace(/-+$/, '')
}

function sinAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '')
}
