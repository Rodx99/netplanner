import { describe, expect, it } from 'vitest'
import { armarConfiguracion, lineasVlan } from './generador.ts'

describe('lineasVlan', () => {
  const ventas = [{ id: 10, nombre: 'Ventas' }]

  it('con dot1q agrega la encapsulación antes de switchport mode trunk', () => {
    const lineas = lineasVlan(ventas, 'GigabitEthernet0/1', true)

    expect(lineas[lineas.indexOf(' switchport mode trunk') - 1]).toBe(' switchport trunk encapsulation dot1q')
    expect(lineasVlan(ventas, 'GigabitEthernet0/1', false)).not.toContain(' switchport trunk encapsulation dot1q')
  })
})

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
