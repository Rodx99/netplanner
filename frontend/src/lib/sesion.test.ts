import { describe, expect, it } from 'vitest'
import { en } from '../i18n/en.ts'
import { es } from '../i18n/es.ts'
import { estaDesactualizada, hashDeLaSesion, reducir, sesionInicial as iniciar } from './sesion.ts'

const sesionInicial = (hash: string) => iniciar(hash, es.ejemplo)

const ejercicio = (red: string, ...subredes: [string, string][]) => ({
  red,
  subredes: subredes.map(([nombre, hosts]) => ({ nombre, hosts })),
})

describe('sesionInicial', () => {
  it('sin link abre el ejemplo ya resuelto y deja la dirección limpia', () => {
    const sesion = sesionInicial('')

    expect(sesion.resultado.valor?.subredes[0].nombre).toBe('TI')
    expect(sesion.linkDanado).toBe(false)
    expect(hashDeLaSesion(sesion)).toBe('')
  })

  it('con link abre ese ejercicio y sus opciones', () => {
    const sesion = sesionInicial('#red=10.0.0.0/24&s=50:Aula&v=99:Aula&dns=1.1.1.1')

    expect(sesion.resultado.valor?.subredes[0].nombre).toBe('Aula')
    expect(sesion.opciones.dns).toBe('1.1.1.1')
    expect(sesion.opciones.vlans.get('Aula')).toBe('99')
    expect(hashDeLaSesion(sesion)).toBe('#red=10.0.0.0/24&s=50:Aula&v=99:Aula&dns=1.1.1.1')
  })

  it('con un link dañado abre el ejemplo y lo avisa', () => {
    const sesion = sesionInicial('#red=10.0.0.0/24&s=50')

    expect(sesion.linkDanado).toBe(true)
    expect(sesion.resultado.valor?.subredes[0].nombre).toBe('TI')
  })

  it('con un link bien armado pero imposible de resolver dice el motivo', () => {
    expect(sesionInicial('#red=10.0.0.0/30&s=50:Aula').resultado.fallo).toMatchObject({ codigo: 'no-alcanza' })
  })

  it('ningún link la rompe, por raro que sea', () => {
    const piezas = ['#', 'red=', 's=', 'v=', 'router=', 'dns=', '&', ':', '/', '%', '+', '10.0.0.0/24', '5:A', '\n', '\u0000', '🖥️', '__proto__', '99999999999', '<b>']
    let semilla = 1
    const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n
    for (let i = 0; i < 3000; i++) {
      const hash = Array.from({ length: azar(14) }, () => piezas[azar(piezas.length)]).join('')
      expect(() => hashDeLaSesion(sesionInicial(hash))).not.toThrow()
    }
  })
})

describe('reducir', () => {
  it('escribir no toca el plan, pero lo marca como viejo hasta volver a calcular', () => {
    const inicial = sesionInicial('')
    const cambio = ejercicio('10.0.0.0/24', ['Aula', '30'])

    const escrita = reducir(inicial, { tipo: 'escribir', ejercicio: cambio })
    expect(escrita.resultado).toBe(inicial.resultado)
    expect(estaDesactualizada(escrita)).toBe(true)

    expect(estaDesactualizada(reducir(escrita, { tipo: 'escribir', ejercicio: inicial.calculado }))).toBe(false)

    const calculada = reducir(escrita, { tipo: 'calcular', ejercicio: cambio })
    expect(estaDesactualizada(calculada)).toBe(false)
    expect(calculada.resultado.valor?.red).toBe('10.0.0.0/24')
  })

  it('al calcular conserva las opciones, pero el link lleva solo las VLAN que siguen existiendo', () => {
    const inicial = reducir(sesionInicial(''), {
      tipo: 'configurar',
      opciones: { ...sesionInicial('').opciones, vlans: new Map([['TI', '99'], ['Ventas', '88']]) },
    })

    const calculada = reducir(inicial, { tipo: 'calcular', ejercicio: ejercicio('10.0.0.0/24', ['Ventas', '30']) })

    expect(hashDeLaSesion(calculada)).toBe('#red=10.0.0.0/24&s=30:Ventas&v=88:Ventas')
  })

  it('si no se puede resolver no hay link que compartir', () => {
    const sesion = reducir(sesionInicial(''), { tipo: 'calcular', ejercicio: ejercicio('10.0.0.0', ['Aula', '30']) })

    expect(hashDeLaSesion(sesion)).toBeNull()
  })

  it('abrir otro link empieza de nuevo', () => {
    const primera = sesionInicial('#red=10.0.0.0/24&s=50:Aula&dns=1.1.1.1')
    const segunda = reducir(primera, { tipo: 'abrir', hash: '#red=172.16.0.0/16&s=9:Lab', ejemplo: es.ejemplo })

    expect(segunda.numero).not.toBe(primera.numero)
    expect(segunda.opciones.dns).toBe('')
    expect(segunda.borrador).toEqual(segunda.calculado)
  })

  it('abrir otro link guarda el ejercicio anterior', () => {
    const primera = sesionInicial('#red=10.0.0.0/24&s=50:Aula')
    const segunda = reducir(primera, { tipo: 'abrir', hash: '#red=10.0.0.0/24&s=5:Otra', ejemplo: es.ejemplo })

    expect(segunda.anterior?.calculado).toEqual(primera.calculado)
  })

  it('marcar la casilla del 3560 en el ejemplo pone enc=1 en la dirección, y desmarcarla la limpia', () => {
    const ejemplo = sesionInicial('')
    const marcada = reducir(ejemplo, { tipo: 'configurar', opciones: { ...ejemplo.opciones, dot1q: true } })
    const desmarcada = reducir(marcada, { tipo: 'configurar', opciones: { ...marcada.opciones, dot1q: false } })

    expect(hashDeLaSesion(marcada)).toMatch(/&enc=1$/)
    expect(hashDeLaSesion(desmarcada)).toBe('')
  })

  it('el mismo ejercicio sin enc avisa, y volver recupera la casilla marcada', () => {
    const conDot1q = sesionInicial('#red=10.0.0.0/24&s=50:Aula&enc=1')
    const sinDot1q = reducir(conDot1q, { tipo: 'abrir', hash: '#red=10.0.0.0/24&s=50:Aula', ejemplo: es.ejemplo })

    expect(sinDot1q.opciones.dot1q).toBe(false)
    expect(sinDot1q.anterior).not.toBeNull()
    expect(reducir(sinDot1q, { tipo: 'volver' }).opciones.dot1q).toBe(true)
  })

  it('abrir el mismo ejercicio que ya está en pantalla no guarda nada que volver', () => {
    const primera = sesionInicial('#red=10.0.0.0/24&s=50:Aula')
    const misma = reducir(primera, { tipo: 'abrir', hash: '#red=10.0.0.0/24&s=50:Aula', ejemplo: es.ejemplo })

    expect(misma.anterior).toBeNull()
  })

  it('volver restaura el ejercicio anterior, con lo que estaba escribiendo, y quita el aviso', () => {
    const escrita = reducir(sesionInicial('#red=10.0.0.0/24&s=50:Aula'), {
      tipo: 'escribir',
      ejercicio: ejercicio('10.0.0.0/24', ['Aula', '60']),
    })
    const abierta = reducir(escrita, { tipo: 'abrir', hash: '#red=10.0.0.0/24&s=5:Otra', ejemplo: es.ejemplo })

    const vuelta = reducir(abierta, { tipo: 'volver' })

    expect(vuelta.calculado).toEqual(escrita.calculado)
    expect(vuelta.borrador).toEqual(escrita.borrador)
    expect(vuelta.anterior).toBeNull()
    expect(vuelta.numero).not.toBe(abierta.numero)
  })

  it('si llegan dos ejercicios seguidos por la dirección, volver lleva al de la persona', () => {
    const propia = sesionInicial('#red=10.0.0.0/24&s=50:Aula')
    const abrir = (hash: string) => ({ tipo: 'abrir', hash, ejemplo: es.ejemplo }) as const
    const segunda = reducir(propia, abrir('#red=10.0.0.0/24&s=5:Otra'))
    const tercera = reducir(segunda, abrir('#red=172.16.0.0/16&s=9:Lab'))

    expect(reducir(tercera, { tipo: 'volver' }).calculado).toEqual(propia.calculado)
  })

  it('el mismo ejercicio escrito de otra forma no borra lo que había para volver', () => {
    const propia = sesionInicial('#red=10.0.0.0/24&s=50:Aula')
    const abrir = (hash: string) => ({ tipo: 'abrir', hash, ejemplo: es.ejemplo }) as const
    const otra = reducir(propia, abrir('#red=10.0.0.0/24&s=5:Otra'))
    const repetida = reducir(otra, abrir('#red=10.0.0.0%2F24&s=5:Otra'))

    expect(repetida.anterior?.calculado).toEqual(propia.calculado)
  })

  it('calcular quita el aviso', () => {
    const abierta = reducir(sesionInicial('#red=10.0.0.0/24&s=50:Aula'), {
      tipo: 'abrir',
      hash: '#red=10.0.0.0/24&s=5:Otra',
      ejemplo: es.ejemplo,
    })

    const calculada = reducir(abierta, { tipo: 'calcular', ejercicio: ejercicio('10.0.0.0/24', ['Otra', '9']) })

    expect(calculada.anterior).toBeNull()
  })

  it('al cambiar de idioma solo traduce el ejemplo sin tocar, y conserva el aviso de link dañado', () => {
    const traducir = { tipo: 'traducir', ejemplo: en.ejemplo } as const
    const danada = reducir(sesionInicial('#roto'), traducir)
    expect(danada.calculado).toEqual(en.ejemplo)
    expect(danada.linkDanado).toBe(true)
    expect(hashDeLaSesion(danada)).toBe('')

    const propia = sesionInicial('#red=10.0.0.0/24&s=50:Aula')
    expect(reducir(propia, traducir).calculado).toBe(propia.calculado)

    const escribiendo = reducir(sesionInicial(''), { tipo: 'escribir', ejercicio: propia.calculado })
    expect(reducir(escribiendo, traducir).borrador).toBe(propia.calculado)
  })
})
