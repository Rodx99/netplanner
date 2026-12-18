import { describe, expect, it } from 'vitest'
import { planificarVlsm } from '../dominio/vlsm.ts'
import { falloDe } from '../test/fallos.ts'
import { configurar, enlacesDe, filasVlan, OPCIONES_INICIALES, type OpcionesConfig } from './configuracion.ts'

const subredes = (red: string, ...pedidos: [string, number][]) =>
  planificarVlsm(red, pedidos.map(([nombre, hosts]) => ({ nombre, hosts }))).subredes

const EJEMPLO = subredes('192.168.10.0/24', ['TI', 100], ['Ventas', 50], ['Gerencia', 20], ['Enlace-R1-R2', 2])
const generar = (cambios: Partial<OpcionesConfig> = {}, redes = EJEMPLO) =>
  configurar(redes, { ...OPCIONES_INICIALES, ...cambios }, 'Generado por NetPlanner')
const lineas = (texto: string | undefined) => texto?.split('\n') ?? []

describe('configurar', () => {
  it('arma el bloque del router con las subinterfaces y el DHCP', () => {
    expect(generar()?.router.texto).toBe(
      [
        '! Generado por NetPlanner',
        'enable',
        'configure terminal',
        'interface GigabitEthernet0/0/0.10',
        ' description TI',
        ' encapsulation dot1Q 10',
        ' ip address 192.168.10.1 255.255.255.128',
        'exit',
        'interface GigabitEthernet0/0/0.20',
        ' description Ventas',
        ' encapsulation dot1Q 20',
        ' ip address 192.168.10.129 255.255.255.192',
        'exit',
        'interface GigabitEthernet0/0/0.30',
        ' description Gerencia',
        ' encapsulation dot1Q 30',
        ' ip address 192.168.10.193 255.255.255.224',
        'exit',
        'interface GigabitEthernet0/0/0',
        ' no shutdown',
        'exit',
        'ip dhcp excluded-address 192.168.10.1',
        'ip dhcp pool TI',
        ' network 192.168.10.0 255.255.255.128',
        ' default-router 192.168.10.1',
        'exit',
        'ip dhcp excluded-address 192.168.10.129',
        'ip dhcp pool Ventas',
        ' network 192.168.10.128 255.255.255.192',
        ' default-router 192.168.10.129',
        'exit',
        'ip dhcp excluded-address 192.168.10.193',
        'ip dhcp pool Gerencia',
        ' network 192.168.10.192 255.255.255.224',
        ' default-router 192.168.10.193',
        'exit',
        'end',
        '',
      ].join('\n'),
    )
  })

  it('arma el bloque del switch con las VLAN y el puerto troncal', () => {
    expect(generar()?.switch.texto).toBe(
      [
        '! Generado por NetPlanner',
        'enable',
        'configure terminal',
        'vlan 10',
        ' name TI',
        'exit',
        'vlan 20',
        ' name Ventas',
        'exit',
        'vlan 30',
        ' name Gerencia',
        'exit',
        'interface GigabitEthernet0/1',
        ' switchport mode trunk',
        ' no shutdown',
        'exit',
        'end',
        '',
      ].join('\n'),
    )
  })

  it('usa las interfaces, el DNS y las VLAN que elige la persona', () => {
    const config = generar({ router: 'g0/0', troncal: 'f0/24', dns: ' 8.8.8.8 ', vlans: new Map([['Ventas', ' 15 ']]) })

    expect(lineas(config?.router.texto)).toContain('interface GigabitEthernet0/0.15')
    expect(lineas(config?.router.texto)).toContain(' encapsulation dot1Q 15')
    expect(lineas(config?.router.texto).filter((l) => l === ' dns-server 8.8.8.8')).toHaveLength(3)
    expect(lineas(config?.switch.texto)).toContain('vlan 15')
    expect(lineas(config?.switch.texto)).toContain('interface FastEthernet0/24')
  })

  it('limpia los nombres con espacios y acentos, y no deja pasar comandos', () => {
    const config = generar({}, subredes('10.0.0.0/24', ['Sala de profesores', 20], ['Administración\nreload', 10], ['???', 5]))

    expect(lineas(config?.switch.texto)).toEqual(
      expect.arrayContaining([' name Sala-de-profesores', ' name Administracion-reload', ' name VLAN-30']),
    )
    expect(lineas(config?.router.texto)).toContain(' description Sala de profesores')
    expect(lineas(config?.router.texto)).not.toContain('reload')
    expect(lineas(config?.router.texto).filter((l) => l.startsWith(' description'))).toHaveLength(2)
  })

  it.each<[string, Partial<OpcionesConfig>, object]>([
    ['interfaz vacía', { router: '' }, { codigo: 'interfaz-invalida', campo: 'router', texto: '' }],
    ['interfaz inventada', { troncal: 'constructor0' }, { codigo: 'interfaz-invalida', campo: 'troncal' }],
    ['interfaz serial', { router: 's0/0/0' }, { codigo: 'interfaz-no-ethernet', campo: 'router', interfaz: 'Serial0/0/0' }],
    ['DNS incompleto', { dns: '8.8.8' }, { codigo: 'dns-invalido', texto: '8.8.8' }],
    ['VLAN vacía', { vlans: new Map([['TI', '']]) }, { codigo: 'vlan-invalida', nombre: 'TI' }],
    ['VLAN 0', { vlans: new Map([['TI', '0']]) }, { codigo: 'vlan-invalida', nombre: 'TI' }],
    ['VLAN 4095', { vlans: new Map([['TI', '4095']]) }, { codigo: 'vlan-invalida', nombre: 'TI' }],
    ['VLAN con letras', { vlans: new Map([['TI', '1e1']]) }, { codigo: 'vlan-invalida', nombre: 'TI' }],
    ['VLAN 1', { vlans: new Map([['TI', '1']]) }, { codigo: 'vlan-reservada', nombre: 'TI', id: 1 }],
    ['VLAN 1002', { vlans: new Map([['TI', '1002']]) }, { codigo: 'vlan-reservada', nombre: 'TI', id: 1002 }],
    ['VLAN repetida', { vlans: new Map([['Ventas', '10']]) }, { codigo: 'vlan-repetida', nombre: 'Ventas', otra: 'TI', id: 10 }],
  ])('rechaza: %s', (_, cambios, fallo) => {
    expect(falloDe(() => generar(cambios))).toMatchObject(fallo)
  })

  it('no hay nada que configurar si todas las subredes son enlaces', () => {
    const enlaces = subredes('10.0.0.0/24', ['R1-R2', 2], ['R2-R3', 1])

    expect(generar({ router: 'cualquier cosa' }, enlaces)).toBeNull()
    expect(filasVlan(enlaces, new Map())).toEqual([])
  })

  it('una subred llamada como algo interno de JavaScript es una subred más', () => {
    const config = generar({}, subredes('10.0.0.0/24', ['constructor', 20], ['__proto__', 10]))

    expect(lineas(config?.switch.texto)).toEqual(expect.arrayContaining(['vlan 10', ' name constructor', ' name proto__']))
  })
})

describe('consejos', () => {
  const codigos = (bloque: { consejos: { codigo: string }[] } | undefined) => bloque?.consejos.map((c) => c.codigo)

  it('da los que ya daba NetPlanner y avisa de los puertos de acceso', () => {
    const config = generar()

    expect(config?.router.consejos).toEqual([
      { codigo: 'conectar', router: 'GigabitEthernet0/0/0', troncal: 'GigabitEthernet0/1' },
      { codigo: 'sin-dns' },
    ])
    expect(config?.switch.consejos).toEqual([
      { codigo: 'puertos-de-acceso', vlan: 10, nombre: 'TI' },
      { codigo: 'nativa-uno' },
      { codigo: 'isl' },
    ])
    expect(codigos(generar({ dns: '1.1.1.1' })?.router)).toEqual(['conectar'])
  })

  it('sin el consejo de ISL cuando ya se agregó dot1q', () => {
    const config = generar({ dot1q: true })

    expect(lineas(config?.switch.texto)).toContain(' switchport trunk encapsulation dot1q')
    expect(codigos(config?.switch)).not.toContain('isl')
    expect(lineas(generar()?.switch.texto)).not.toContain(' switchport trunk encapsulation dot1q')
  })

  it('con dot1q avisa que un 2960 o un 2950 rechazan esa línea', () => {
    expect(codigos(generar({ dot1q: true })?.switch)).toContain('dot1q')
    expect(codigos(generar()?.switch)).not.toContain('dot1q')
  })

  it('avisa antes de pegar si hay VLAN extendidas', () => {
    const config = generar({ vlans: new Map([['Ventas', '1006']]) })

    expect(config?.switch.consejos[0]).toEqual({ codigo: 'vlan-extendida' })
    expect(codigos(generar({ vlans: new Map([['Ventas', '1001']]) })?.switch)).not.toContain('vlan-extendida')
  })

  it('avisa cuando la subred está llena y el router le saca lugar a un equipo', () => {
    const config = generar({}, subredes('10.0.0.0/24', ['Aula', 62], ['Oficina', 61]))

    expect(config?.router.consejos[0]).toEqual({ codigo: 'subred-llena', nombre: 'Aula', hosts: 62 })
    expect(codigos(config?.router)?.filter((c) => c === 'subred-llena')).toHaveLength(1)
  })
})

describe('filasVlan', () => {
  it('numera de 10 en 10 en el orden del plan, sin contar los enlaces', () => {
    const redes = subredes('10.0.0.0/24', ['A', 5], ['Enlace', 2], ['B', 50])

    expect(filasVlan(redes, new Map([['A', '99']])).map((f) => [f.subred.nombre, f.valor, f.indice])).toEqual([
      ['B', '10', 0],
      ['A', '99', 1],
    ])
  })
})

describe('enlacesDe', () => {
  it('da una dirección para cada router', () => {
    expect(enlacesDe(EJEMPLO)).toEqual([
      { nombre: 'Enlace-R1-R2', primera: '192.168.10.225', segunda: '192.168.10.226', mascara: '255.255.255.252' },
    ])
  })
})
