import { useIdioma } from '../i18n/contexto'
import type { Modo } from '../lib/enlace'

const MODOS = ['resolver', 'practicar'] as const

interface Props {
  modo: Modo
  onCambiar: (modo: Modo) => void
}

/** Resolver muestra el plan entero; practicar lo oculta para que la persona escriba las respuestas. */
export function SelectorModo({ modo, onCambiar }: Props) {
  const { t } = useIdioma()
  return (
    <div className="segmentos selector-modo" role="group" aria-label={t.practica.modo}>
      {MODOS.map((m) => (
        <button key={m} type="button" aria-pressed={m === modo} onClick={() => onCambiar(m)}>
          {t.practica[m]}
        </button>
      ))}
    </div>
  )
}
