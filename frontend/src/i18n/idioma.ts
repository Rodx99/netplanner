/** Qué idioma usar: el que la persona eligió antes o, si no, el primero de su navegador que la página habla. */
export type Idioma = 'es' | 'en'

export const IDIOMAS: readonly { codigo: Idioma; nombre: string }[] = [
  { codigo: 'es', nombre: 'Español' },
  { codigo: 'en', nombre: 'English' },
]

const CLAVE = 'netplanner.idioma'

function esIdioma(texto: string | null): texto is Idioma {
  return IDIOMAS.some((i) => i.codigo === texto)
}

export function detectarIdioma(preferidos: readonly string[]): Idioma {
  return preferidos.map((p) => p.toLowerCase().split('-')[0]).find(esIdioma) ?? 'en'
}

export function idiomaInicial(): Idioma {
  const guardado = leerGuardado()
  return esIdioma(guardado) ? guardado : detectarIdioma(navigator.languages)
}

export function guardarIdioma(idioma: Idioma): void {
  try {
    localStorage.setItem(CLAVE, idioma)
  } catch {
    // Con el almacenamiento bloqueado la elección vale solo para esta visita.
  }
}

function leerGuardado(): string | null {
  try {
    return localStorage.getItem(CLAVE)
  } catch {
    return null
  }
}
