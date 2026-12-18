import { describe, expect, it } from 'vitest'
import { admiteTroncal, normalizarInterfaz, normalizarSubinterfaz } from './interfaces.ts'

describe('normalizarInterfaz', () => {
  it.each([
    ['g0/0/1', 'GigabitEthernet0/0/1'],
    ['Gi0/1', 'GigabitEthernet0/1'],
    ['GigabitEthernet 0/0', 'GigabitEthernet0/0'],
    [' fa0/1 ', 'FastEthernet0/1'],
    ['F0/24', 'FastEthernet0/24'],
    ['te1/1/1', 'TenGigabitEthernet1/1/1'],
    ['eth0', 'Ethernet0'],
    ['s0/1/0', 'Serial0/1/0'],
    ['po1', 'Port-channel1'],
    ['vlan10', 'Vlan10'],
    ['lo0', 'Loopback0'],
  ])('%s es %s', (texto, nombre) => {
    expect(normalizarInterfaz(texto)).toBe(nombre)
  })

  it.each(['', 'g', '0/1', 'x0/1', 'g0/0/0/1', 'g0/0/0.10', 'g 0/ 1', 'g0/1\nreload', 'constructor0', 'valueOf1'])(
    'no reconoce "%s"',
    (texto) => {
      expect(normalizarInterfaz(texto)).toBeNull()
    },
  )
})

describe('admiteTroncal', () => {
  it('solo las interfaces Ethernet y los Port-channel llevan 802.1Q', () => {
    expect(['GigabitEthernet0/0/1', 'FastEthernet0/1', 'TenGigabitEthernet1/1/1', 'Port-channel1'].every(admiteTroncal)).toBe(true)
    expect(['Serial0/1/0', 'Loopback0', 'Vlan10'].some(admiteTroncal)).toBe(false)
  })
})

describe('normalizarSubinterfaz', () => {
  it.each([
    ['g0/0/0.10', 'GigabitEthernet0/0/0.10'],
    ['Gi0/1.4094', 'GigabitEthernet0/1.4094'],
    ['fa0/0', 'FastEthernet0/0'],
    [' s0/1/0 ', 'Serial0/1/0'],
  ])('%s es %s', (texto, nombre) => {
    expect(normalizarSubinterfaz(texto)).toBe(nombre)
  })

  it.each(['g0/0/0.', 'g0/0/0.0', 'g0/0/0.10.1', 'g0/0/0.4294967296', 'x0/1.10', 'g0/1.10\nreload', 'g0/0/0.1\u0663'])(
    'rechaza %j',
    (texto) => {
      expect(normalizarSubinterfaz(texto)).toBeNull()
    },
  )
})
