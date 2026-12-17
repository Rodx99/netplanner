import { useEffect, useState, type ReactNode } from 'react'
import { ContextoIdioma, TEXTOS } from './contexto.ts'
import { guardarIdioma, idiomaInicial, type Idioma } from './idioma.ts'

export function ProveedorIdioma({ children }: { children: ReactNode }) {
  const [idioma, setIdioma] = useState(idiomaInicial)
  const t = TEXTOS[idioma]

  useEffect(() => {
    document.documentElement.lang = idioma
    document.title = t.documento
  }, [idioma, t])

  const cambiar = (nuevo: Idioma) => {
    guardarIdioma(nuevo)
    setIdioma(nuevo)
  }

  return <ContextoIdioma value={{ idioma, t, cambiar }}>{children}</ContextoIdioma>
}
