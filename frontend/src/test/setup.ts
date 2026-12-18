import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

/** jsdom no dibuja la página, así que no trae estas funciones que todo navegador tiene. */
export function simularPantalla({ celular }: { celular: boolean }) {
  window.matchMedia = ((consulta: string) => ({ matches: celular, media: consulta })) as typeof window.matchMedia
}

export function simularIdiomas(...idiomas: string[]) {
  Object.defineProperty(navigator, 'languages', { value: idiomas, configurable: true })
}

beforeEach(() => {
  simularPantalla({ celular: false })
  simularIdiomas('es-BO', 'es')
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})
