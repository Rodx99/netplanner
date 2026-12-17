import { describe, expect, it } from 'vitest'
import { armarConfiguracion } from './generador.ts'

describe('armarConfiguracion', () => {
  it('entra en modo configuración aunque el equipo esté recién abierto, y sale al final', () => {
    expect(armarConfiguracion('Generado por NetPlanner', ['vlan 10'])).toBe(
      '! Generado por NetPlanner\nenable\nconfigure terminal\nvlan 10\nend\n',
    )
  })

  it.each([' name Ventas\nreload', ' name Ventas\r', ' name Administración', '\tname x'])(
    'se niega a entregar una línea con caracteres peligrosos: %j',
    (linea) => {
      expect(() => armarConfiguracion('x', [linea])).toThrow(/no permitidos/)
    },
  )
})
