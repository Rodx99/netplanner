import { describe, expect, it } from 'vitest'
import { OPCIONES_INICIALES } from '../ios/configuracion.ts'
import { crearHash, leerHash, PEDIDO_IPV6_INICIAL, quitarInvisibles, type Compartido } from './enlace.ts'

const ejercicio = (red: string, ...subredes: [string, string][]): Compartido['ejercicio'] => ({
  red,
  subredes: subredes.map(([nombre, hosts]) => ({ nombre, hosts })),
})

describe('crearHash', () => {
  it('arma un link corto y legible', () => {
    const hash = crearHash({
      ejercicio: ejercicio('192.168.10.0/24', ['TI', '100'], ['Sala de profesores', '50']),
      opciones: OPCIONES_INICIALES,
      modo: 'resolver',
    })

    expect(hash).toBe('#red=192.168.10.0/24&s=100:TI&s=50:Sala+de+profesores')
  })

  it('agrega solo las opciones que cambiaron', () => {
    const hash = crearHash({
      ejercicio: ejercicio('10.0.0.0/24', ['A', '5']),
      opciones: { ...OPCIONES_INICIALES, router: 'g0/0', dns: '8.8.8.8', vlans: new Map([['A', '99']]) },
      modo: 'resolver',
    })

    expect(hash).toBe('#red=10.0.0.0/24&s=5:A&v=99:A&router=g0/0&dns=8.8.8.8')
  })
})

describe('leerHash', () => {
  it('recupera exactamente lo que se compartió, con cualquier carácter', () => {
    const compartido: Compartido = {
      ejercicio: ejercicio('10.0.0.0/255.255.255.0', ['Administración', '50'], ['R&D: piso 2', '10'], ['a+b=c #1 100% 🖥️', '2']),
      opciones: {
        router: 'GigabitEthernet0/0',
        troncal: 'fa0/24',
        dns: '1.1.1.1',
        vlans: new Map([['R&D: piso 2', '15'], ['Administración', '']]),
        dot1q: true,
      },
      modo: 'practicar',
    }

    expect(leerHash(crearHash(compartido))).toEqual(compartido)
  })

  it('modo=practica viaja en el link y sin modo abre en resolver', () => {
    const practica = crearHash({ ejercicio: ejercicio('10.0.0.0/24', ['A', '5']), opciones: OPCIONES_INICIALES, modo: 'practicar' })

    expect(practica).toBe('#red=10.0.0.0/24&s=5:A&modo=practica')
    expect(leerHash(practica)).toMatchObject({ modo: 'practicar' })
    expect(leerHash('#red=10.0.0.0/24&s=5:A')).toMatchObject({ modo: 'resolver' })
  })

  it('enc=1 viaja en el link y un link viejo abre sin dot1q', () => {
    const conDot1q = crearHash({
      ejercicio: ejercicio('10.0.0.0/24', ['A', '5']),
      opciones: { ...OPCIONES_INICIALES, dot1q: true },
      modo: 'resolver',
    })

    expect(conDot1q).toBe('#red=10.0.0.0/24&s=5:A&enc=1')
    expect(leerHash(conDot1q)).toMatchObject({ opciones: { dot1q: true } })
    expect(leerHash('#red=10.0.0.0/24&s=5:A')).toMatchObject({ opciones: { dot1q: false } })
  })

  it('completa lo que no viene con las opciones iniciales', () => {
    expect(leerHash('#red=10.0.0.0/24&s=5:A')).toEqual({
      ejercicio: ejercicio('10.0.0.0/24', ['A', '5']),
      opciones: OPCIONES_INICIALES,
      modo: 'resolver',
    })
  })

  it('entiende el link aunque una app haya codificado los signos', () => {
    expect(leerHash('#red=10.0.0.0%2F24&s=5%3AAula%201')).toMatchObject({
      ejercicio: ejercicio('10.0.0.0/24', ['Aula 1', '5']),
    })
  })

  it('recorta los espacios de los nombres y acepta emojis compuestos', () => {
    expect(leerHash('#red=10.0.0.0/24&s=5:%20Aula%20&s=3:%F0%9F%91%A9%E2%80%8D%F0%9F%92%BB')).toMatchObject({
      ejercicio: ejercicio('10.0.0.0/24', ['Aula', '5'], ['👩‍💻', '3']),
    })
  })

  it.each(['', '#'])('sin nada después del link no hay ejercicio: "%s"', (hash) => {
    expect(leerHash(hash)).toBe('vacio')
  })

  it.each([
    ['sin red', '#s=5:A'],
    ['sin subredes', '#red=10.0.0.0/24'],
    ['cortado en los hosts', '#red=10.0.0.0/24&s=5:A&s=5'],
    ['hosts que no son número', '#red=10.0.0.0/24&s=mil:A'],
    ['subred sin nombre', '#red=10.0.0.0/24&s=5:'],
    ['VLAN mal escrita', '#red=10.0.0.0/24&s=5:A&v=A'],
    ['una red larguísima', `#red=${'1'.repeat(51)}&s=5:A`],
    ['un nombre larguísimo', `#red=10.0.0.0/24&s=5:${'a'.repeat(61)}`],
    ['una opción larguísima', `#red=10.0.0.0/24&s=5:A&dns=${'1'.repeat(51)}`],
    ['un enc que no es 1', '#red=10.0.0.0/24&s=5:A&enc=si'],
    ['un modo que no existe', '#red=10.0.0.0/24&s=5:A&modo=examen'],
    ['demasiadas subredes', `#red=10.0.0.0/8${'&s=5:A'.repeat(257)}`],
    ['demasiadas VLAN', `#red=10.0.0.0/8&s=5:A${'&v=9:A'.repeat(257)}`],
    ['un salto de línea en un nombre', '#red=10.0.0.0/24&s=5:A%0Areload'],
    ['texto que se da vuelta', '#red=10.0.0.0/24&s=2:R1-R2%E2%80%AE'],
    ['un separador de línea Unicode', '#red=10.0.0.0/24&s=5:A%E2%80%A8B'],
    ['un nombre hecho solo de espacios', '#red=10.0.0.0/24&s=5:%20%20'],
    ['cualquier otra cosa', '#seccion'],
    ['porcentajes rotos', '#%E0%A4%A'],
  ])('avisa que está dañado: %s', (_, hash) => {
    expect(leerHash(hash)).toBe('danado')
  })
})

describe('quitarInvisibles', () => {
  it('saca los caracteres que no se ven o que dan vuelta el texto, y deja el resto', () => {
    expect(quitarInvisibles('Aula\u202E 1\u0000\u2028\u200F')).toBe('Aula 1')
    expect(quitarInvisibles('Administración 👩‍💻')).toBe('Administración 👩‍💻')
  })
})

describe('la herramienta IPv6 en el link', () => {
  const ipv6 = { prefijo: '2001:db8:acad::/48', nuevo: '64', cantidad: '8' }
  const soloIpv6: Compartido = { ejercicio: null, opciones: OPCIONES_INICIALES, modo: 'resolver', herramienta: 'ipv6', ipv6 }

  it('herramienta=ipv6 viaja en el link y un link viejo abre en IPv4', () => {
    const hash = crearHash(soloIpv6)

    expect(hash).toBe('#herramienta=ipv6&p6=2001:db8:acad::/48&n6=64&c6=8')
    expect(leerHash(hash)).toEqual(soloIpv6)
    const viejo = leerHash('#red=10.0.0.0/24&s=5:A')
    expect(typeof viejo === 'object' && (viejo.herramienta ?? 'ipv4')).toBe('ipv4')
  })

  it('lleva también el ejercicio de IPv4 cuando lo hay', () => {
    const conIpv4 = { ...soloIpv6, ejercicio: ejercicio('10.0.0.0/24', ['A', '5']) }
    const hash = crearHash(conIpv4)

    expect(hash).toBe('#red=10.0.0.0/24&s=5:A&herramienta=ipv6&p6=2001:db8:acad::/48&n6=64&c6=8')
    expect(leerHash(hash)).toEqual(conIpv4)
  })

  it('sin cantidad no la pone, y lo que no viene se completa con lo de siempre', () => {
    expect(crearHash({ ...soloIpv6, ipv6: { ...ipv6, cantidad: '' } })).toBe('#herramienta=ipv6&p6=2001:db8:acad::/48&n6=64')
    // Sin c6 la cantidad queda vacía: es justo lo que significa no ponerla.
    expect(leerHash('#herramienta=ipv6')).toEqual({ ...soloIpv6, ipv6: { ...PEDIDO_IPV6_INICIAL, cantidad: '' } })
  })

  it('en IPv4 lo de IPv6 no viaja y, si viene, no se lee', () => {
    expect(crearHash({ ...soloIpv6, ejercicio: ejercicio('10.0.0.0/24', ['A', '5']), herramienta: 'ipv4' })).toBe(
      '#red=10.0.0.0/24&s=5:A',
    )
    expect(leerHash('#red=10.0.0.0/24&s=5:A&p6=2001:db8::/32')).toEqual({
      ejercicio: ejercicio('10.0.0.0/24', ['A', '5']),
      opciones: OPCIONES_INICIALES,
      modo: 'resolver',
    })
  })

  it('un valor que no existe se marca como dañado, igual que en modo y enc; sin herramienta, nada cambia', () => {
    expect(leerHash('#red=10.0.0.0/24&s=5:A&herramienta=ipv9')).toBe('danado')
    expect(leerHash('#red=10.0.0.0/24&s=5:A&modo=x')).toBe('danado')
    expect(leerHash('#red=10.0.0.0/24&s=5:A&enc=9')).toBe('danado')
    expect(leerHash('#red=10.0.0.0/24&s=5:A&herramienta=ipv4')).toEqual(leerHash('#red=10.0.0.0/24&s=5:A'))
  })

  it.each([
    '#herramienta=ipv7',
    '#herramienta=ipv6&n6=abc',
    '#herramienta=ipv6&n6=1280',
    '#herramienta=ipv6&c6=12345',
    `#herramienta=ipv6&p6=${'a'.repeat(51)}`,
    '#herramienta=ipv6&p6=2001:db8::/48%E2%80%AE',
    '#herramienta=ipv6&red=10.0.0.0/24',
    '#herramienta=ipv6&enc=9',
    '#herramienta=ipv6&modo=x',
    '#herramienta=ipv6&v=sin-dos-puntos',
    `#herramienta=ipv6&router=${'g'.repeat(51)}`,
  ])('un link de IPv6 armado a mano y mal se marca como dañado: %s', (hash) => {
    expect(leerHash(hash)).toBe('danado')
  })
})
