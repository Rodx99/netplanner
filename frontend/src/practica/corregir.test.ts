import { describe, expect, it } from 'vitest'
import { planificarVlsm } from '../dominio/vlsm.ts'
import { corregir, pista, type Respuesta } from './corregir.ts'

// Ventas, 50 hosts en 192.168.10.0/24: 192.168.10.0/26, hosts de .1 a .62 y broadcast .63.
const [ventas] = planificarVlsm('192.168.10.0/24', [{ nombre: 'Ventas', hosts: 50 }]).subredes
const VACIA: Respuesta = { red: '', primer: '', ultimo: '', broadcast: '' }
const nota = (cambios: Partial<Respuesta>) => corregir(ventas, { ...VACIA, ...cambios })

describe('corregir', () => {
  it('con todo bien marca los cuatro campos bien', () => {
    expect(
      corregir(ventas, { red: '192.168.10.0/26', primer: '192.168.10.1', ultimo: '192.168.10.62', broadcast: '192.168.10.63' }),
    ).toEqual({ red: 'bien', primer: 'bien', ultimo: 'bien', broadcast: 'bien' })
  })

  it.each(['192.168.10.0/26', '192.168.10.0 255.255.255.192', '192.168.10.0/255.255.255.192'])(
    'acepta la red con prefijo o con máscara: %s',
    (red) => {
      expect(nota({ red }).red).toBe('bien')
    },
  )

  it.each([' 192.168.10.0/26 ', '192.168.10.0 / 26', '192.168.10.0   255.255.255.192'])('ignora espacios de más: %j', (red) => {
    expect(nota({ red }).red).toBe('bien')
    expect(nota({ primer: ' 192.168.10.1 ' }).primer).toBe('bien')
  })

  it('marca mal el broadcast de otra subred', () => {
    expect(nota({ broadcast: '192.168.10.127' }).broadcast).toBe('mal')
  })

  it.each([
    ['con bits de host', '192.168.10.5/26'],
    ['con otro prefijo', '192.168.10.0/25'],
    ['con la wildcard en vez de la máscara', '192.168.10.0 0.0.0.63'],
    ['sin prefijo', '192.168.10.0'],
    ['con texto cualquiera', 'no sé'],
  ])('marca mal la red escrita %s', (_, red) => {
    expect(nota({ red }).red).toBe('mal')
  })

  it.each(['', '   '])('un campo vacío no cuenta como error: %j', (vacio) => {
    expect(nota({ red: vacio, primer: vacio })).toEqual({ red: 'vacio', primer: 'vacio', ultimo: 'vacio', broadcast: 'vacio' })
  })
})

describe('pista', () => {
  it.each([
    ['red', '192.168.10.0', 'sinMascara'],
    ['red', '192.168.10.0 0.0.0.63', 'wildcard'],
    ['red', '192.168.10.0/0.0.0.63', 'wildcard'],
    ['red', '192.168.10.0/25', 'mascara'],
    ['red', '192.168.10.0 255.255.255.0', 'mascara'],
    ['red', '192.168.10.5/26', 'direccion'],
    ['red', '192.168.10.64 255.255.255.192', 'direccion'],
    ['red', 'la red/26', 'formatoRed'],
    ['red', '192.168.10.0/26/2', 'formatoRed'],
    ['primer', '192.168.10.0', 'esLaRed'],
    ['ultimo', '192.168.10.63', 'esElBroadcast'],
    ['primer', '192.168.10.63', 'esElBroadcast'],
    ['broadcast', '192.168.10.62', 'esUnHost'],
    ['broadcast', '192.168.10.0', 'esLaRed'],
    ['ultimo', '192.168.10.256', 'formato'],
  ] as const)('%s %j: %s', (campo, texto, esperada) => {
    expect(pista(ventas, campo, texto)).toBe(esperada)
  })

  it.each([
    ['red', '192.168.10.0/26'],
    ['primer', ''],
    ['broadcast', '192.168.10.127'],
    ['primer', '192.168.10.2'],
    ['red', '10.0.0.0/8'],
  ] as const)('sin pista si está bien, vacío o mal sin un motivo claro: %s %j', (campo, texto) => {
    expect(pista(ventas, campo, texto)).toBeNull()
  })
})
