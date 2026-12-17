import { describe, expect, it } from 'vitest'
import { explicar } from './explicacion.ts'
import { planificarVlsm } from './vlsm.ts'

const cuentas = (red: string, ...hosts: number[]) =>
  explicar(planificarVlsm(red, hosts.map((h, i) => ({ nombre: `S${i}`, hosts: h }))).subredes)

describe('explicar', () => {
  it('da los números de la cuenta: hosts + red + broadcast y el bloque donde entran', () => {
    expect(cuentas('192.168.10.0/24', 50)).toMatchObject([{ necesarias: 52, bits: 6, bloque: 64 }])
  })

  it('cuando entra justo, el bloque es igual a lo que se necesita', () => {
    expect(cuentas('192.168.10.0/24', 62)).toMatchObject([{ necesarias: 64, bits: 6, bloque: 64 }])
  })

  it('un solo host ocupa un bloque de 4', () => {
    expect(cuentas('192.168.10.0/24', 1)).toMatchObject([{ necesarias: 3, bits: 2, bloque: 4 }])
  })

  it('cada subred empieza después del broadcast de la anterior', () => {
    const explicaciones = cuentas('192.168.10.0/24', 50, 20, 2)

    expect(explicaciones.map((e) => [e.anterior, e.subred.red])).toEqual([
      [null, '192.168.10.0'],
      ['192.168.10.63', '192.168.10.64'],
      ['192.168.10.95', '192.168.10.96'],
    ])
  })
})
