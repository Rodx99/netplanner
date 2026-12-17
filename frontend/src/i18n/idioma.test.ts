import { describe, expect, it, vi } from 'vitest'
import { detectarIdioma, guardarIdioma, idiomaInicial } from './idioma.ts'

describe('detectarIdioma', () => {
  it.each<[string[], string]>([
    [['es-BO', 'en'], 'es'],
    [['en-US', 'es'], 'en'],
    [['pt-BR', 'es-AR', 'en'], 'es'],
    [['ES'], 'es'],
    [['de-DE'], 'en'],
    [[], 'en'],
  ])('con %j elige %s', (preferidos, esperado) => {
    expect(detectarIdioma(preferidos)).toBe(esperado)
  })
})

describe('idiomaInicial', () => {
  it('respeta lo que la persona eligió antes', () => {
    guardarIdioma('en')

    expect(idiomaInicial()).toBe('en')
  })

  it('ignora un valor guardado que no conoce', () => {
    localStorage.setItem('netplanner.idioma', 'klingon')

    expect(idiomaInicial()).toBe('es')
  })

  it('funciona aunque el navegador bloquee el almacenamiento', () => {
    const bloqueado = () => {
      throw new DOMException('bloqueado', 'SecurityError')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(bloqueado)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(bloqueado)

    expect(() => guardarIdioma('en')).not.toThrow()
    expect(idiomaInicial()).toBe('es')
  })
})
