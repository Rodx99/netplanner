import { describe, expect, it } from 'vitest'
import { intentar } from '../dominio/errores.ts'
import { planificarVlsm } from '../dominio/vlsm.ts'
import { OPCIONES_INICIALES } from './configuracion.ts'
import { configurarOspf, generarOspf, OPCIONES_OSPF_INICIALES, type ConfigOspf } from './ospf.ts'

const base: ConfigOspf = {
  proceso: 10,
  routerId: '1.1.1.1',
  redes: [
    { red: '192.168.10.0/26', area: 0 },
    { red: '10.0.0.1/30', area: 0 },
  ],
  pasivas: ['g0/0/0.10'],
  anchoBandaReferencia: null,
  rutaPorDefecto: false,
}
const ospf = (cambios: Partial<ConfigOspf> = {}) => generarOspf({ ...base, ...cambios }, 'Generado por NetPlanner')
const codigos = (cambios: Partial<ConfigOspf> = {}) => ospf(cambios).consejos.map((c) => c.codigo)
const falla = (cambios: Partial<ConfigOspf>) => intentar(() => ospf(cambios)).fallo

const plan = planificarVlsm('192.168.10.0/24', [
  { nombre: 'Ventas Ñandú 🚀', hosts: 50 },
  { nombre: 'TI', hosts: 20 },
  { nombre: 'R1-R2', hosts: 2 },
]).subredes

describe('generarOspf', () => {
  it('anuncia cada subred con su wildcard', () => {
    expect(ospf().texto).toBe(
      [
        '! Generado por NetPlanner',
        'enable',
        'configure terminal',
        'router ospf 10',
        ' router-id 1.1.1.1',
        ' network 192.168.10.0 0.0.0.63 area 0',
        ' network 10.0.0.0 0.0.0.3 area 0',
        ' passive-interface GigabitEthernet0/0/0.10',
        'exit',
        'end',
        '',
      ].join('\n'),
    )
  })

  it('agrega el ancho de banda de referencia y la ruta por defecto', () => {
    const lineas = ospf({ anchoBandaReferencia: 1000, rutaPorDefecto: true }).texto.split('\n')

    expect(lineas).toContain(' auto-cost reference-bandwidth 1000')
    expect(lineas).toContain(' default-information originate')
    expect(lineas.indexOf(' auto-cost reference-bandwidth 1000')).toBeLessThan(lineas.indexOf(' network 192.168.10.0 0.0.0.63 area 0'))
  })

  it.each([
    ['1.1.1', 'router-id-invalido'],
    ['256.1.1.1', 'router-id-invalido'],
    ['01.1.1.1', 'router-id-invalido'],
    ['', 'router-id-invalido'],
    ['0.0.0.0', 'router-id-cero'],
  ])('un router-id inválido da error: %j', (routerId, codigo) => {
    expect(falla({ routerId })?.codigo).toBe(codigo)
  })

  it('acepta el router-id con espacios alrededor', () => {
    expect(ospf({ routerId: ' 2.2.2.2 ' }).texto).toContain(' router-id 2.2.2.2\n')
  })

  it.each([0, 65536, 1.5, Number.NaN])('rechaza el proceso %s', (proceso) => {
    expect(falla({ proceso })?.codigo).toBe('ospf-proceso-invalido')
  })

  it('rechaza una interfaz pasiva inválida o repetida', () => {
    expect(falla({ pasivas: ['x0/1'] })).toEqual({ codigo: 'pasiva-invalida', texto: 'x0/1' })
    expect(falla({ pasivas: ['g0/0/0.10', 'Gi0/0/0.10'] })).toEqual({
      codigo: 'pasiva-repetida',
      interfaz: 'GigabitEthernet0/0/0.10',
    })
  })

  it('rechaza redes que se solapan', () => {
    expect(falla({ redes: [{ red: '10.0.0.0/16', area: 0 }, { red: '10.0.5.0/24', area: 0 }] })).toEqual({
      codigo: 'redes-solapadas',
      una: '10.0.0.0/16',
      otra: '10.0.5.0/24',
    })
  })

  it('avisa como la API: varias áreas, área que no es la 0 y ancho de banda', () => {
    expect(codigos()).toEqual([])
    expect(codigos({ redes: [{ red: '10.0.0.0/24', area: 2 }, { red: '10.0.1.0/24', area: 1 }] })).toEqual(['ospf-varias-areas'])
    expect(ospf({ redes: [{ red: '10.0.0.0/24', area: 2 }, { red: '10.0.1.0/24', area: 1 }] }).consejos[0]).toEqual({
      codigo: 'ospf-varias-areas',
      areas: [1, 2],
    })
    expect(codigos({ redes: [{ red: '10.0.0.0/24', area: 3 }] })).toEqual(['ospf-area-no-cero'])
    expect(codigos({ anchoBandaReferencia: 1000 })).toEqual(['ospf-ancho-de-banda'])
  })

  it('sin interfaces pasivas, lo aconseja', () => {
    expect(codigos({ pasivas: [] })).toEqual(['ospf-sin-pasivas'])
  })
})

describe('configurarOspf, desde el plan', () => {
  const opciones = { ...OPCIONES_INICIALES, router: 'g0/0/0' }

  it('anuncia todas las subredes del plan en el área 0, también los enlaces', () => {
    const lineas = configurarOspf(plan, opciones, OPCIONES_OSPF_INICIALES, 'c').texto.split('\n')

    expect(lineas.filter((l) => l.startsWith(' network '))).toEqual([
      ' network 192.168.10.0 0.0.0.63 area 0',
      ' network 192.168.10.64 0.0.0.31 area 0',
      ' network 192.168.10.96 0.0.0.3 area 0',
    ])
    expect(lineas).toContain(' router-id 1.1.1.1')
    expect(lineas).toContain('router ospf 1')
  })

  it('una línea passive-interface por cada subinterfaz LAN', () => {
    const lineas = configurarOspf(plan, opciones, OPCIONES_OSPF_INICIALES, 'c').texto.split('\n')

    expect(lineas.filter((l) => l.startsWith(' passive-interface '))).toEqual([
      ' passive-interface GigabitEthernet0/0/0.10',
      ' passive-interface GigabitEthernet0/0/0.20',
    ])
  })

  it('sigue los números de VLAN que eligió la persona', () => {
    const texto = configurarOspf(plan, { ...opciones, vlans: new Map([['TI', '30']]) }, OPCIONES_OSPF_INICIALES, 'c').texto

    expect(texto).toContain(' passive-interface GigabitEthernet0/0/0.30\n')
  })

  it('sin la casilla de pasivas no pone ninguna y lo aconseja', () => {
    const bloque = configurarOspf(plan, opciones, { ...OPCIONES_OSPF_INICIALES, pasivas: false }, 'c')

    expect(bloque.texto).not.toContain('passive-interface')
    expect(bloque.consejos.map((c) => c.codigo)).toEqual(['ospf-sin-pasivas'])
  })

  it('lee el proceso y la ruta por defecto que eligió la persona', () => {
    const texto = configurarOspf(plan, opciones, { ...OPCIONES_OSPF_INICIALES, proceso: ' 20 ', rutaPorDefecto: true }, 'c').texto

    expect(texto).toContain('router ospf 20\n')
    expect(texto).toContain(' default-information originate\n')
    expect(intentar(() => configurarOspf(plan, opciones, { ...OPCIONES_OSPF_INICIALES, proceso: 'diez' }, 'c')).fallo?.codigo).toBe(
      'ospf-proceso-invalido',
    )
  })

  it('los nombres con tildes o emojis no llegan al texto', () => {
    const texto = configurarOspf(plan, opciones, OPCIONES_OSPF_INICIALES, 'c').texto

    expect(texto).toMatch(/^[\x20-\x7e\n]*$/)
    expect(texto).not.toMatch(/Ventas|Ñandú|TI\b/)
  })
})
