import { useState } from 'react'
import type { PlanVlsm } from '../dominio/vlsm'
import { useIdioma } from '../i18n/contexto'
import { colorDeSubred } from '../lib/colores'
import { segmentosDelMapa, ultimaDireccion } from '../lib/ip'

// Debajo de esta fracción del ancho el texto no entra; el bloque queda con su color y su detalle.
const FRACCION_MINIMA_PARA_ETIQUETA = 0.07
// Con más bloques que estos, separados no entran en un celular: el mapa los pone pegados.
const SEGMENTOS_PARA_MAPA_DENSO = 40

interface Props {
  plan: PlanVlsm
  resaltada: number | null
  onResaltar: (indice: number | null) => void
}

export function MapaDirecciones({ plan, resaltada, onResaltar }: Props) {
  const { t } = useIdioma()
  const [libreSenalado, setLibreSenalado] = useState<string | null>(null)
  const segmentos = segmentosDelMapa(plan)
  const total = segmentos.reduce((suma, s) => suma + s.tamano, 0)
  const [inicioRed] = plan.red.split('/')
  const subredSenalada = resaltada === null ? undefined : plan.subredes[resaltada]

  const detalle = () => {
    if (libreSenalado) return t.mapa.bloqueLibre(libreSenalado)
    return subredSenalada ? t.mapa.subred(subredSenalada) : t.mapa.senalar
  }

  return (
    <section className="tarjeta" aria-labelledby="titulo-mapa">
      <h2 id="titulo-mapa">{t.mapa.titulo}</h2>
      <p className="ayuda">{t.mapa.ayuda}</p>
      <ol className={segmentos.length > SEGMENTOS_PARA_MAPA_DENSO ? 'mapa denso' : 'mapa'}>
        {segmentos.map((s) => {
          const conEtiqueta = s.tamano / total >= FRACCION_MINIMA_PARA_ETIQUETA
          const estilo = { flexGrow: s.tamano }
          if (s.tipo === 'libre') {
            return (
              <li
                key={s.cidr}
                className="bloque libre"
                style={estilo}
                aria-label={t.mapa.bloqueLibre(s.cidr)}
                tabIndex={0}
                onMouseEnter={() => setLibreSenalado(s.cidr)}
                onMouseLeave={() => setLibreSenalado(null)}
                onFocus={() => setLibreSenalado(s.cidr)}
                onBlur={() => setLibreSenalado(null)}
              >
                {conEtiqueta && <span>{t.mapa.libre}</span>}
              </li>
            )
          }
          const { subred, indice } = s
          return (
            <li
              key={`${subred.red}/${subred.prefijo}`}
              className="bloque"
              data-resaltado={resaltada === indice}
              style={{ ...estilo, backgroundColor: colorDeSubred(indice) }}
              aria-label={t.mapa.subred(subred)}
              tabIndex={0}
              onMouseEnter={() => onResaltar(indice)}
              onMouseLeave={() => onResaltar(null)}
              onFocus={() => onResaltar(indice)}
              onBlur={() => onResaltar(null)}
            >
              {conEtiqueta && (
                <span>
                  {subred.nombre} <small>/{subred.prefijo}</small>
                </span>
              )}
            </li>
          )
        })}
      </ol>
      <div className="escala ip" aria-hidden="true">
        <span>{inicioRed}</span>
        <span>{ultimaDireccion(plan.red)}</span>
      </div>
      {/* En el celular no hay cursor: el detalle se lee acá al tocar un bloque. */}
      <p className="ayuda detalle-del-mapa" aria-hidden="true">{detalle()}</p>
    </section>
  )
}
