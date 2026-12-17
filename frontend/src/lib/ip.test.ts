import { describe, expect, it } from 'vitest'
import type { PlanVlsm } from '../dominio/vlsm'
import { enteroAIp, ipAEntero, segmentosDelMapa, tamanoBloque, ultimaDireccion } from './ip'

const plan: PlanVlsm = {
  red: '192.168.10.0/24',
  subredes: [
    { nombre: 'TI', hosts_solicitados: 100, hosts_utiles: 126, red: '192.168.10.0', prefijo: 25,
      mascara: '255.255.255.128', primer_host: '192.168.10.1', ultimo_host: '192.168.10.126',
      broadcast: '192.168.10.127' },
    { nombre: 'Enlace', hosts_solicitados: 2, hosts_utiles: 2, red: '192.168.10.128', prefijo: 30,
      mascara: '255.255.255.252', primer_host: '192.168.10.129', ultimo_host: '192.168.10.130',
      broadcast: '192.168.10.131' },
  ],
  direcciones_usadas: 132,
  direcciones_libres: 124,
  porcentaje_uso: 51.56,
  espacio_libre: ['192.168.10.192/26', '192.168.10.132/30', '192.168.10.136/29', '192.168.10.144/28',
    '192.168.10.160/27'],
}

describe('ip', () => {
  it('convierte una IPv4 a entero sin desbordar', () => {
    expect(ipAEntero('0.0.0.1')).toBe(1)
    expect(ipAEntero('192.168.10.0')).toBe(3232238080)
    expect(ipAEntero('255.255.255.255')).toBe(4294967295)
  })

  it('convierte de entero a IPv4 y calcula la última dirección de una red', () => {
    expect(enteroAIp(4294967295)).toBe('255.255.255.255')
    expect(enteroAIp(3232238080)).toBe('192.168.10.0')
    expect(ultimaDireccion('192.168.10.0/24')).toBe('192.168.10.255')
    expect(ultimaDireccion('10.0.0.0/8')).toBe('10.255.255.255')
  })

  it('calcula el tamaño de un bloque', () => {
    expect(tamanoBloque(24)).toBe(256)
    expect(tamanoBloque(30)).toBe(4)
  })

  it('ordena subredes y bloques libres por dirección y cubre toda la red', () => {
    const segmentos = segmentosDelMapa(plan)

    expect(segmentos.map((s) => (s.tipo === 'subred' ? s.subred.nombre : s.cidr))).toEqual([
      'TI', 'Enlace', '192.168.10.132/30', '192.168.10.136/29', '192.168.10.144/28', '192.168.10.160/27',
      '192.168.10.192/26',
    ])
    expect(segmentos.reduce((total, s) => total + s.tamano, 0)).toBe(256)
  })
})
