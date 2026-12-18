import { describe, expect, it } from 'vitest'
import { descripcionIos, nombresIos } from './nombres.ts'

const nombrar = (...nombres: string[]) => nombresIos(nombres.map((nombre, i) => ({ id: (i + 1) * 10, nombre })))
const NOMBRE_VALIDO = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,31}$/

describe('nombresIos', () => {
  it.each([
    ['Ventas', 'Ventas'],
    ['Enlace-R1_R2.a', 'Enlace-R1_R2.a'],
    ['Sala de profesores', 'Sala-de-profesores'],
    ['Administración', 'Administracion'],
    ['  Piso  2 (norte) ', 'Piso-2-norte'],
    ['-Ventas-', 'Ventas'],
    ['R&D', 'R-D'],
  ])('"%s" queda como %s', (nombre, esperado) => {
    expect(nombrar(nombre)).toEqual([esperado])
  })

  it('usa el número de VLAN si no queda ninguna letra', () => {
    expect(nombrar('???', '销售')).toEqual(['VLAN-10', 'VLAN-20'])
  })

  it('corta en 32 caracteres sin dejar un guion suelto', () => {
    expect(nombrar('Departamento de Administracion y Finanzas')).toEqual(['Departamento-de-Administracion-y'])
    expect(nombrar(`${'a'.repeat(31)} bbb`)).toEqual(['a'.repeat(31)])
  })

  it('no repite nombres, porque el switch y el DHCP no los aceptan repetidos', () => {
    expect(nombrar('Ventas 1', 'Ventas-1', 'ventas.1', 'VENTAS-1', 'Ventas-1-2')).toEqual([
      'Ventas-1',
      'Ventas-1-2',
      'ventas.1',
      'VENTAS-1-3',
      'Ventas-1-2-2',
    ])
    const largos = nombrar('a'.repeat(40), 'a'.repeat(41))
    expect(new Set(largos).size).toBe(2)
    expect(largos.every((n) => NOMBRE_VALIDO.test(n))).toBe(true)
  })

  it('no deja pasar comandos ni caracteres de control', () => {
    for (const nombre of ['Ventas\nreload', 'Ventas\r\n!', 'a; reload', '‮abc', 'x\u0000y', 'a b']) {
      const [limpio] = nombrar(nombre)
      expect(limpio).toMatch(NOMBRE_VALIDO)
    }
  })
})

describe('descripcionIos', () => {
  it.each([
    ['Sala de profesores', 'Sala de profesores'],
    ['Administración (piso 2)', 'Administracion (piso 2)'],
    ['R&D "norte"', 'R D norte'],
    ['Ventas\nreload', 'Ventas reload'],
    ['  -- Ventas', 'Ventas'],
  ])('"%s" queda como "%s"', (texto, esperado) => {
    expect(descripcionIos(texto)).toBe(esperado)
  })

  it('devuelve null si no queda nada y corta en 80 caracteres', () => {
    expect(descripcionIos('???')).toBeNull()
    expect(descripcionIos('a'.repeat(100))).toHaveLength(80)
  })
})
