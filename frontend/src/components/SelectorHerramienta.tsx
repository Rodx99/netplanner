import { useIdioma } from '../i18n/contexto'
import type { Herramienta } from '../lib/enlace'

const HERRAMIENTAS = ['ipv4', 'ipv6'] as const

interface Props {
  herramienta: Herramienta
  onCambiar: (herramienta: Herramienta) => void
}

/** IPv4 es el plan VLSM con su configuración; IPv6 divide un prefijo en subredes iguales. */
export function SelectorHerramienta({ herramienta, onCambiar }: Props) {
  const { t } = useIdioma()
  return (
    <div className="segmentos selector-herramienta" role="group" aria-label={t.herramienta.etiqueta}>
      {HERRAMIENTAS.map((h) => (
        <button key={h} type="button" aria-pressed={h === herramienta} onClick={() => onCambiar(h)}>
          {t.herramienta[h]}
        </button>
      ))}
    </div>
  )
}
