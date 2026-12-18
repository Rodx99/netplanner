import { describe, expect, it } from 'vitest'
import type { Fallo } from '../dominio/errores.ts'
import { planificarVlsm } from '../dominio/vlsm.ts'
import { explicar } from '../dominio/explicacion.ts'
import type { Consejo } from '../ios/configuracion.ts'
import { en } from './en.ts'
import { es } from './es.ts'

const explicaciones = explicar(
  planificarVlsm('192.168.10.0/24', [{ nombre: 'Ventas', hosts: 50 }, { nombre: 'Caja', hosts: 1 }]).subredes,
)

describe('la cuenta en palabras', () => {
  it('en español', () => {
    const [ventas, caja] = explicaciones

    expect(es.pasos.necesarias(ventas)).toBe('50 hosts + red + broadcast = 52')
    expect(es.pasos.bloque(ventas)).toBe('52 entran en un bloque de 64, que es 2⁶')
    expect(es.pasos.prefijo(ventas)).toBe('32 − 6 = /26, máscara 255.255.255.192')
    expect(es.pasos.comienzo(ventas)).toBe('192.168.10.0, al principio de la red')
    expect(es.pasos.comienzo(caja)).toBe('192.168.10.64, justo después del broadcast anterior (192.168.10.63)')
    expect(es.pasos.necesarias(caja)).toBe('1 host + red + broadcast = 3')
  })

  it('en inglés', () => {
    const [ventas, caja] = explicaciones

    expect(en.pasos.necesarias(ventas)).toBe('50 hosts + network + broadcast = 52')
    expect(en.pasos.bloque(ventas)).toBe('52 fit in a block of 64, which is 2⁶')
    expect(en.pasos.comienzo(caja)).toBe('192.168.10.64, right after the previous broadcast (192.168.10.63)')
  })
})

const FALLOS: Fallo[] = [
  { codigo: 'red-sin-prefijo', texto: 'DATO' },
  { codigo: 'red-invalida', texto: 'DATO' },
  { codigo: 'sin-subredes' },
  { codigo: 'sin-nombre', posicion: 3 },
  { codigo: 'hosts-invalidos', nombre: 'DATO' },
  { codigo: 'nombre-repetido', nombre: 'DATO' },
  { codigo: 'no-alcanza', red: 'DATO', necesarias: 512, disponibles: 256, prefijo: 23 },
  { codigo: 'no-alcanza', red: 'DATO', necesarias: 2 ** 33, disponibles: 256, prefijo: null },
  { codigo: 'interfaz-invalida', campo: 'router', texto: 'DATO' },
  { codigo: 'interfaz-invalida', campo: 'troncal', texto: '' },
  { codigo: 'interfaz-no-ethernet', campo: 'router', interfaz: 'DATO' },
  { codigo: 'dns-invalido', texto: 'DATO' },
  { codigo: 'vlan-invalida', nombre: 'DATO' },
  { codigo: 'vlan-reservada', nombre: 'DATO', id: 1 },
  { codigo: 'vlan-reservada', nombre: 'DATO', id: 1003 },
  { codigo: 'vlan-repetida', nombre: 'DATO', otra: 'OTRA', id: 10 },
]
const CONSEJOS: Consejo[] = [
  { codigo: 'subred-llena', nombre: 'DATO', hosts: 62 },
  { codigo: 'conectar', router: 'DATO', troncal: 'OTRA' },
  { codigo: 'sin-dns' },
  { codigo: 'puertos-de-acceso', vlan: 10, nombre: 'DATO' },
  { codigo: 'nativa-uno' },
  { codigo: 'isl' },
  { codigo: 'dot1q' },
  { codigo: 'vlan-extendida' },
]

describe.each([['español', es], ['inglés', en]])('mensajes en %s', (_, t) => {
  it.each(FALLOS)('el error $codigo nombra el dato que falló', (fallo) => {
    const texto = t.fallo(fallo)

    expect(texto).toMatch(/\.$/)
    expect(texto).not.toMatch(/undefined|null|NaN/)
    if (Object.values(fallo).includes('DATO')) expect(texto).toContain('DATO')
  })

  it('los consejos de la casilla del 3560 la nombran con el mismo texto que la casilla', () => {
    expect(t.consejo({ codigo: 'isl' })).toContain(t.configuracion.dot1q)
    expect(t.consejo({ codigo: 'dot1q' })).toContain(t.configuracion.dot1q)
  })

  it.each(CONSEJOS)('el consejo $codigo se entiende', (consejo) => {
    const texto = t.consejo(consejo)

    expect(texto.length).toBeGreaterThan(20)
    expect(texto).not.toMatch(/undefined|null|NaN/)
    if (Object.values(consejo).includes('DATO')) expect(texto).toContain('DATO')
  })

  it('explica la subred llena con los números correctos', () => {
    const texto = t.consejo({ codigo: 'subred-llena', nombre: 'Aula', hosts: 62 })

    expect(texto).toContain('61')
    expect(texto).toContain('63')
    expect(texto).toMatch(/62 direcciones útiles|62 usable addresses/)
  })

  it('dice que el router usa la primera dirección útil, no la de red', () => {
    expect(t.configuracion.ayuda).toMatch(/primera dirección útil|first usable address/)
  })

  it('pone entre comillas los nombres que vienen del ejercicio', () => {
    expect(t.consejo({ codigo: 'puertos-de-acceso', vlan: 10, nombre: 'DATO' })).toMatch(/[«“]DATO[»”]/)
    expect(t.configuracion.enlace({ nombre: 'DATO', primera: '1', segunda: '2', mascara: '3' })).toMatch(/^[«“]DATO[»”]/)
  })
})

describe('las marcas de la práctica', () => {
  it.each([es, en])('no repiten la palabra del botón Comprobar, para no confundirse con él', (textos) => {
    const boton = textos.practica.comprobar.toLowerCase()
    for (const marca of [textos.practica.mal, ...Object.values(textos.practica.pistas)]) {
      expect(marca.toLowerCase()).not.toContain(boton)
    }
  })
})

describe('el pie', () => {
  it.each([
    [es, 'Hecho por Rodx99.'],
    [en, 'Made by Rodx99.'],
  ])('firma con el usuario de GitHub', (textos, autor) => {
    expect(textos.pie.autor).toBe(autor)
  })
})
