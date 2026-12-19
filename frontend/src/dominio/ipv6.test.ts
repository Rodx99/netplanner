import { describe, expect, it } from 'vitest'
import { intentar } from './errores.ts'
import { comprimirIpv6, LIMITE_SUBREDES, parsearIpv6, subdividirIpv6 } from './ipv6.ts'

const ip = (texto: string): bigint => {
  const valor = parsearIpv6(texto)
  if (valor === null) throw new Error(`no se pudo leer ${texto}`)
  return valor
}
const falla = (prefijo: string, nuevo = 64, cantidad: number | null = null) =>
  intentar(() => subdividirIpv6(prefijo, nuevo, cantidad)).fallo

describe('comprimirIpv6', () => {
  it.each([
    ['2001:db8:0:0:1:0:0:1', '2001:db8::1:0:0:1'],
    ['2001:db8:0:1:1:1:1:1', '2001:db8:0:1:1:1:1:1'],
    ['2001:0DB8:0000:0000:0000:0000:0000:0001', '2001:db8::1'],
    ['0:0:0:0:0:0:0:0', '::'],
    ['0:0:0:0:0:0:0:1', '::1'],
    ['1:0:0:0:0:0:0:0', '1::'],
    ['1:0:0:2:0:0:0:3', '1:0:0:2::3'],
    ['fe80:0:0:0:0:0:0:0', 'fe80::'],
    ['0:0:0:0:0:ffff:102:304', '::ffff:1.2.3.4'],
    ['0:0:0:0:0:ffff:0:0', '::ffff:0.0.0.0'],
  ])('%s se escribe %s', (texto, comprimida) => {
    expect(comprimirIpv6(ip(texto))).toBe(comprimida)
  })

  it('comprime el tramo de ceros más largo, y el primero si empatan', () => {
    expect(comprimirIpv6(ip('2001:0:0:1:0:0:0:1'))).toBe('2001:0:0:1::1')
    expect(comprimirIpv6(ip('2001:0:0:1:0:0:1:1'))).toBe('2001::1:0:0:1:1')
  })
})

describe('parsearIpv6', () => {
  it.each([
    ['::', 0n],
    ['::1', 1n],
    ['2001:db8::', 0x2001_0db8n << 96n],
    ['2001:db8::1.2.3.4', (0x2001_0db8n << 96n) | 0x0102_0304n],
    ['1:2:3:4:5:6:7::', 0x0001_0002_0003_0004_0005_0006_0007_0000n],
    ['::2:3:4:5:6:7:8', 0x0000_0002_0003_0004_0005_0006_0007_0008n],
  ])('lee %s', (texto, valor) => {
    expect(parsearIpv6(texto)).toBe(valor)
  })

  it.each([
    '',
    ':',
    '1:2',
    '1::2::3',
    ':1::2',
    '1::2:',
    '1:2:3:4:5:6:7:8:9',
    '1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8::',
    '12345::',
    'g::',
    '::1.2.3',
    '::01.2.3.4',
    '::256.1.1.1',
    '2001:db8::١',
    ' ::1',
    '1:2:3:4:5:6:7:8:1.2.3.4',
    '0000:0000:0000:0000:0000:0000:0000:0000:0000',
  ])('rechaza %j', (texto) => {
    expect(parsearIpv6(texto)).toBeNull()
  })
})

describe('subdividirIpv6', () => {
  it('2001:db8::/32 en /48 da 2001:db8::/48 y 2001:db8:1::/48', () => {
    const plan = subdividirIpv6('2001:db8::/32', 48, 2)

    expect(plan).toEqual({
      prefijo: '2001:db8::/32',
      nuevoPrefijo: 48,
      tipo: 'documentacion',
      totalSubredes: 65536n,
      subredes: ['2001:db8::/48', '2001:db8:1::/48'],
      truncado: true,
    })
  })

  it('lista todas si entran y corrige los bits de host del prefijo', () => {
    const plan = subdividirIpv6(' 2001:DB8:acad:1::/062 ', 64)

    expect(plan.prefijo).toBe('2001:db8:acad::/62')
    expect(plan.subredes).toEqual([
      '2001:db8:acad::/64',
      '2001:db8:acad:1::/64',
      '2001:db8:acad:2::/64',
      '2001:db8:acad:3::/64',
    ])
    expect(plan.truncado).toBe(false)
  })

  it(`muestra como mucho ${LIMITE_SUBREDES} subredes, aunque se pidan más o no se diga cuántas`, () => {
    expect(subdividirIpv6('2001:db8::/32', 64).subredes).toHaveLength(LIMITE_SUBREDES)
    expect(subdividirIpv6('2001:db8::/32', 64).totalSubredes).toBe(2n ** 32n)
    expect(subdividirIpv6('::/0', 128).totalSubredes).toBe(2n ** 128n)
  })

  it.each([
    ['2001:db8::/32', 'documentacion'],
    ['2001:db8::/31', 'unicast-global'],
    ['fe80::/64', 'enlace-local'],
    ['fd00:1::/48', 'ula'],
    ['ff02::/16', 'multicast'],
    ['2a00:1450::/32', 'unicast-global'],
    ['::/8', 'otro'],
    ['::/0', 'otro'],
  ] as const)('%s es de tipo %s', (prefijo, tipo) => {
    expect(subdividirIpv6(prefijo, 64 > Number(prefijo.split('/')[1]) ? 64 : 128, 1).tipo).toBe(tipo)
  })

  it('quita los mismos espacios de los extremos que Python, ni uno más', () => {
    expect(subdividirIpv6('\x1c2001:db8::/48\x85\u3000', 64, 1).prefijo).toBe('2001:db8::/48')
    expect(falla('\ufeff2001:db8::/48')?.codigo).toBe('ipv6-invalida')
  })

  it('rechaza un prefijo nuevo menor o igual al original', () => {
    expect(falla('2001:db8::/48', 48)).toEqual({ codigo: 'ipv6-nuevo-prefijo', desde: 49 })
    expect(falla('2001:db8::/48', 40)).toEqual({ codigo: 'ipv6-nuevo-prefijo', desde: 49 })
    expect(falla('2001:db8::/48', 129)).toEqual({ codigo: 'ipv6-nuevo-prefijo', desde: 49 })
    expect(falla('2001:db8::1/128', 128)).toEqual({ codigo: 'ipv6-nuevo-prefijo', desde: 129 })
  })

  it.each([0, -1, 1025, 1.5])('rechaza la cantidad %s', (cantidad) => {
    expect(falla('2001:db8::/48', 64, cantidad)).toEqual({ codigo: 'ipv6-cantidad' })
  })

  it.each([
    ['2001:db8::', { codigo: 'ipv6-sin-prefijo', texto: '2001:db8::' }],
    ['2001:db8::/', { codigo: 'ipv6-invalida', texto: '2001:db8::/' }],
    ['2001:db8::/129', { codigo: 'ipv6-invalida', texto: '2001:db8::/129' }],
    ['2001:db8::/+48', { codigo: 'ipv6-invalida', texto: '2001:db8::/+48' }],
    ['2001:db8::/48/64', { codigo: 'ipv6-invalida', texto: '2001:db8::/48/64' }],
    ['fe80::%eth0/64', { codigo: 'ipv6-invalida', texto: 'fe80::%eth0/64' }],
    ['192.168.1.0/24', { codigo: 'ipv6-invalida', texto: '192.168.1.0/24' }],
    [`2001:db8:${'0:'.repeat(20)}/64`, { codigo: 'ipv6-invalida', texto: `2001:db8:${'0:'.repeat(20)}/64` }],
  ])('rechaza %j', (prefijo, fallo) => {
    expect(falla(prefijo)).toEqual(fallo)
  })
})
