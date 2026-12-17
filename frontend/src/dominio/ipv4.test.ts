import { describe, expect, it } from 'vitest'
import { falloDe } from '../test/fallos.ts'
import { mascaraDe, parsearDireccion, parsearRed } from './ipv4.ts'

describe('parsearDireccion', () => {
  it.each([
    ['0.0.0.0', 0],
    ['192.168.10.0', 3232238080],
    ['255.255.255.255', 4294967295],
  ])('lee %s', (texto, numero) => {
    expect(parsearDireccion(texto)).toBe(numero)
  })

  it.each(['', '1.2.3', '1.2.3.4.5', '256.1.1.1', '01.2.3.4', '1.2.3.00', '1..3.4', '1.2.3.a', ' 1.2.3.4', '1.2.3.-4'])(
    'rechaza "%s"',
    (texto) => {
      expect(parsearDireccion(texto)).toBeNull()
    },
  )
})

describe('parsearRed', () => {
  it.each([
    ['192.168.10.0/24', 24],
    ['192.168.10.0/255.255.255.0', 24],
    ['192.168.10.0/0.0.0.255', 24],
    ['192.168.10.0/024', 24],
    ['  192.168.10.0/24 ', 24],
    ['192.168.10.0/255.255.255.255', 32],
    ['192.168.10.0/32', 32],
  ])('entiende %s', (texto, prefijo) => {
    expect(parsearRed(texto)).toEqual({ inicio: 3232238080, prefijo })
  })

  it('descarta los bits de host', () => {
    expect(parsearRed('192.168.10.77/24')).toEqual({ inicio: 3232238080, prefijo: 24 })
    expect(parsearRed('255.255.255.255/1')).toEqual({ inicio: 2147483648, prefijo: 1 })
    expect(parsearRed('192.168.10.0/0.0.0.0')).toEqual({ inicio: 0, prefijo: 0 })
  })

  it('pide el prefijo en vez de adivinarlo', () => {
    expect(falloDe(() => parsearRed('192.168.10.0'))).toEqual({ codigo: 'red-sin-prefijo', texto: '192.168.10.0' })
  })

  it.each([
    '192.168.010.0/24',
    '192.168.10.0/33',
    '192.168.10.0/',
    '/24',
    '1.2.3/24',
    '10.0.0.1/24/8',
    '192.168.10.0/255.0.255.0',
    '192.168.10.0/-1',
    '192.168.10.0/2 4',
    'a/b',
  ])('rechaza "%s"', (texto) => {
    expect(falloDe(() => parsearRed(texto))).toEqual({ codigo: 'red-invalida', texto })
  })
})

describe('mascaraDe', () => {
  it.each([
    [0, '0.0.0.0'],
    [1, '128.0.0.0'],
    [20, '255.255.240.0'],
    [26, '255.255.255.192'],
    [30, '255.255.255.252'],
    [32, '255.255.255.255'],
  ])('/%i es %s', (prefijo, mascara) => {
    expect(mascaraDe(prefijo)).toBe(mascara)
  })
})
