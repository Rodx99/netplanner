import { describe, expect, it } from 'vitest'
import { planificarVlsm } from '../dominio/vlsm.ts'
import { crearAleatorio, ejercicioAlAzar } from './azar.ts'

const NOMBRES = ['Ventas', 'TI', 'Gerencia', 'Contabilidad', 'Bodega', 'Recepción', 'Marketing', 'Soporte']
const sortear = (semilla: number) => ejercicioAlAzar(crearAleatorio(semilla), NOMBRES)

describe('ejercicioAlAzar', () => {
  it('con la misma semilla sale el mismo ejercicio', () => {
    expect(sortear(42)).toEqual(sortear(42))
    expect(sortear(42)).not.toEqual(sortear(43))
  })

  it('1000 ejercicios al azar se pueden resolver', () => {
    const cantidades = new Set<number>()
    let conEnlace = 0
    for (let semilla = 1; semilla <= 1000; semilla++) {
      const { red, subredes } = sortear(semilla)
      const plan = planificarVlsm(red, subredes.map(({ nombre, hosts }) => ({ nombre, hosts: Number(hosts) })))

      expect(red).toMatch(/^192\.168\.(?:\d|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])\.0\/24$/)
      expect(plan.subredes.length).toBeGreaterThanOrEqual(2)
      expect(plan.subredes.length).toBeLessThanOrEqual(5)
      expect(new Set(subredes.map((s) => s.nombre)).size).toBe(subredes.length)
      expect(subredes.every(({ hosts }) => Number(hosts) >= 2 && Number(hosts) <= 60)).toBe(true)
      cantidades.add(subredes.length)
      conEnlace += subredes.some(({ hosts }) => hosts === '2') ? 1 : 0
    }
    // Que salgan ejercicios variados: de 2 a 5 subredes, y con enlace más o menos la mitad de las veces.
    expect([...cantidades].sort()).toEqual([2, 3, 4, 5])
    expect(conEnlace).toBeGreaterThan(400)
    expect(conEnlace).toBeLessThan(650)
  })
})
