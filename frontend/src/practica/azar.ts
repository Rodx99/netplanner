/** Ejercicios VLSM al azar para practicar. Con la misma semilla sale siempre el mismo ejercicio. */
import { intentar } from '../dominio/errores.ts'
import { planificarVlsm } from '../dominio/vlsm.ts'
import type { Ejercicio } from '../lib/enlace.ts'

const SUBREDES_MINIMAS = 2
const SUBREDES_MAXIMAS = 4
// Desde 3: la página toma una subred de hasta 2 hosts como enlace entre routers, sin VLAN.
const HOSTS_MINIMOS = 3
const HOSTS_MAXIMOS = 60
const HOSTS_DE_UN_ENLACE = 2
const NOMBRE_DEL_ENLACE = 'R1-R2'
const TERCER_OCTETO_MAXIMO = 254
const INTENTOS = 50

/** mulberry32: rápido y suficiente para sortear ejercicios. No sirve para nada secreto. */
export function crearAleatorio(semilla: number): () => number {
  let estado = semilla >>> 0
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0
    let t = estado
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

/**
 * Una red 192.168.N.0/24 con 2 a 4 departamentos de 3 a 60 hosts y, la mitad de las veces, un enlace entre
 * routers. Si no entra en la red se vuelve a sortear; `nombres` necesita al menos 4 nombres distintos.
 */
export function ejercicioAlAzar(aleatorio: () => number, nombres: readonly string[]): Ejercicio {
  for (let intento = 0; intento < INTENTOS; intento++) {
    const ejercicio = sortear(aleatorio, nombres)
    if (seResuelve(ejercicio)) return ejercicio
  }
  // Con estos límites casi nunca llega acá: dos departamentos de 60 siempre entran en un /24.
  return {
    red: '192.168.1.0/24',
    subredes: nombres.slice(0, SUBREDES_MINIMAS).map((nombre) => ({ nombre, hosts: String(HOSTS_MAXIMOS) })),
  }
}

function sortear(aleatorio: () => number, nombres: readonly string[]): Ejercicio {
  const entero = (desde: number, hasta: number) => desde + Math.floor(aleatorio() * (hasta - desde + 1))
  const cantidad = entero(SUBREDES_MINIMAS, SUBREDES_MAXIMAS)
  const departamentos = mezclar(nombres, aleatorio)
    .slice(0, cantidad)
    .map((nombre) => ({ nombre, hosts: String(entero(HOSTS_MINIMOS, HOSTS_MAXIMOS)) }))
  const enlace = aleatorio() < 0.5 ? [{ nombre: NOMBRE_DEL_ENLACE, hosts: String(HOSTS_DE_UN_ENLACE) }] : []
  return { red: `192.168.${entero(0, TERCER_OCTETO_MAXIMO)}.0/24`, subredes: [...departamentos, ...enlace] }
}

/** Fisher-Yates sobre una copia. */
function mezclar(nombres: readonly string[], aleatorio: () => number): string[] {
  const copia = [...nombres]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1))
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }
  return copia
}

function seResuelve({ red, subredes }: Ejercicio): boolean {
  const pedidos = subredes.map(({ nombre, hosts }) => ({ nombre, hosts: Number(hosts) }))
  return intentar(() => planificarVlsm(red, pedidos)).fallo === null
}
