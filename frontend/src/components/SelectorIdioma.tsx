import { useIdioma } from '../i18n/contexto'
import { IDIOMAS } from '../i18n/idioma'

export function SelectorIdioma() {
  const { idioma, t, cambiar } = useIdioma()
  return (
    <div className="segmentos" role="group" aria-label={t.cabecera.idioma}>
      {IDIOMAS.map(({ codigo, nombre }) => (
        <button
          key={codigo}
          type="button"
          lang={codigo}
          aria-pressed={codigo === idioma}
          title={nombre}
          onClick={() => cambiar(codigo)}
        >
          {codigo.toUpperCase()} <span className="solo-lectores">{nombre}</span>
        </button>
      ))}
    </div>
  )
}
