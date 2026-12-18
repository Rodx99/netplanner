import { createContext, use } from 'react'
import { en } from './en.ts'
import { es, type Textos } from './es.ts'
import type { Idioma } from './idioma.ts'

export const TEXTOS: Record<Idioma, Textos> = { es, en }

export interface ValorIdioma {
  idioma: Idioma
  t: Textos
  cambiar: (idioma: Idioma) => void
}

export const ContextoIdioma = createContext<ValorIdioma | null>(null)

export function useIdioma(): ValorIdioma {
  const valor = use(ContextoIdioma)
  if (!valor) throw new Error('useIdioma necesita un ProveedorIdioma más arriba.')
  return valor
}
