import { describe, expect, it } from 'vitest'
import { falloDe } from '../test/fallos.ts'
import { planificarVlsm, prefijoPara } from './vlsm.ts'

const pedir = (...pedidos: [string, number][]) => pedidos.map(([nombre, hosts]) => ({ nombre, hosts }))

describe('planificarVlsm', () => {
  it('asigna de mayor a menor sin huecos', () => {
    const plan = planificarVlsm(
      '192.168.10.0/24',
      pedir(['Ventas', 50], ['TI', 100], ['Enlace', 2], ['Gerencia', 20]),
    )

    expect(plan.subredes.map((s) => [s.nombre, s.red, s.prefijo, s.hosts_utiles])).toEqual([
      ['TI', '192.168.10.0', 25, 126],
      ['Ventas', '192.168.10.128', 26, 62],
      ['Gerencia', '192.168.10.192', 27, 30],
      ['Enlace', '192.168.10.224', 30, 2],
    ])
    expect(plan.direcciones_usadas).toBe(228)
    expect(plan.direcciones_libres).toBe(28)
    expect(plan.porcentaje_uso).toBe(89.06)
    expect(plan.espacio_libre).toEqual(['192.168.10.228/30', '192.168.10.232/29', '192.168.10.240/28'])
  })

  it('da todos los datos de cada subred', () => {
    const plan = planificarVlsm('192.168.10.0/24', pedir(['Ventas', 50]))

    expect(plan.subredes[0]).toEqual({
      nombre: 'Ventas',
      hosts_solicitados: 50,
      hosts_utiles: 62,
      red: '192.168.10.0',
      prefijo: 26,
      mascara: '255.255.255.192',
      primer_host: '192.168.10.1',
      ultimo_host: '192.168.10.62',
      broadcast: '192.168.10.63',
    })
  })

  it('con empate respeta el orden de entrada', () => {
    const plan = planificarVlsm('10.0.0.0/24', pedir(['A', 10], ['B', 10], ['C', 10]))

    expect(plan.subredes.map((s) => s.nombre)).toEqual(['A', 'B', 'C'])
  })

  it('no toca la lista que recibe', () => {
    const pedidos = pedir(['Chica', 2], ['Grande', 100])
    planificarVlsm('10.0.0.0/24', pedidos)

    expect(pedidos.map((p) => p.nombre)).toEqual(['Chica', 'Grande'])
  })

  it('normaliza la red si viene con bits de host', () => {
    const plan = planificarVlsm('192.168.10.77/24', pedir(['A', 10]))

    expect(plan.red).toBe('192.168.10.0/24')
    expect(plan.subredes[0].red).toBe('192.168.10.0')
  })

  it('redondea el porcentaje como Python: en el medio exacto, al par', () => {
    const uso = (hosts: number) => planificarVlsm('192.168.1.0/24', pedir(['A', hosts])).porcentaje_uso

    expect(uso(6)).toBe(3.12) // 8 de 256 = 3,125
    expect(planificarVlsm('192.168.1.0/24', pedir(['A', 14], ['B', 6])).porcentaje_uso).toBe(9.38) // 24 de 256 = 9,375
  })

  it('cubre los extremos del espacio IPv4', () => {
    const todo = planificarVlsm('0.0.0.0/0', pedir(['Todo', 2 ** 31]))
    expect(todo.subredes[0].prefijo).toBe(0)
    expect(todo.subredes[0].broadcast).toBe('255.255.255.255')
    expect(todo.espacio_libre).toEqual([])

    const final = planificarVlsm('255.255.255.0/24', pedir(['A', 100]))
    expect(final.espacio_libre).toEqual(['255.255.255.128/25'])
  })

  it('dice cuánto falta y qué red alcanzaría', () => {
    expect(falloDe(() => planificarVlsm('192.168.10.0/24', pedir(['A', 200], ['B', 200])))).toEqual({
      codigo: 'no-alcanza',
      red: '192.168.10.0/24',
      necesarias: 512,
      disponibles: 256,
      prefijo: 23,
    })
    expect(falloDe(() => planificarVlsm('192.168.10.0/24', pedir(['A', 200], ['B', 2])))).toMatchObject({
      necesarias: 260,
      prefijo: 23,
    })
    expect(falloDe(() => planificarVlsm('10.0.0.0/31', pedir(['A', 1])))).toMatchObject({
      codigo: 'no-alcanza',
      prefijo: 30,
    })
  })

  it('no sugiere una red cuando ni todo IPv4 alcanza', () => {
    expect(falloDe(() => planificarVlsm('0.0.0.0/0', pedir(['A', 2 ** 31], ['B', 1])))).toMatchObject({
      codigo: 'no-alcanza',
      prefijo: null,
    })
  })

  it('rechaza una lista vacía, nombres vacíos y nombres repetidos', () => {
    expect(falloDe(() => planificarVlsm('10.0.0.0/24', []))).toEqual({ codigo: 'sin-subredes' })
    expect(falloDe(() => planificarVlsm('10.0.0.0/24', pedir(['A', 5], ['  ', 5])))).toEqual({
      codigo: 'sin-nombre',
      posicion: 2,
    })
    expect(falloDe(() => planificarVlsm('10.0.0.0/24', pedir(['Ñandú', 5], ['ñandú', 5])))).toEqual({
      codigo: 'nombre-repetido',
      nombre: 'ñandú',
    })
  })

  it('con cantidades enormes dice que no alcanza, como Python, y no inventa otro motivo', () => {
    expect(planificarVlsm('0.0.0.0/0', pedir(['A', 3_000_000_000])).subredes[0].prefijo).toBe(0)
    expect(falloDe(() => planificarVlsm('192.168.10.0/24', pedir(['A', 9_999_999_999])))).toEqual({
      codigo: 'no-alcanza',
      red: '192.168.10.0/24',
      necesarias: 17_179_869_184,
      disponibles: 256,
      prefijo: null,
    })
    expect(falloDe(() => planificarVlsm('10.0.0.0/8', pedir(['A', 2 ** 32 + 5])))).toMatchObject({ codigo: 'no-alcanza' })
  })

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('rechaza %d hosts', (hosts) => {
    expect(falloDe(() => planificarVlsm('10.0.0.0/8', pedir(['A', hosts])))).toEqual({
      codigo: 'hosts-invalidos',
      nombre: 'A',
    })
  })
})

describe('prefijoPara', () => {
  it.each([
    [1, 30],
    [2, 30],
    [3, 29],
    [6, 29],
    [7, 28],
    [62, 26],
    [63, 25],
    [254, 24],
    [2 ** 31, 0],
  ])('%i hosts entran en un /%i', (hosts, prefijo) => {
    expect(prefijoPara(hosts)).toBe(prefijo)
  })
})
