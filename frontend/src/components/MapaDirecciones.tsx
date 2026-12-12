import type { PlanVlsm } from '../api/vlsm'
import { colorDeSubred } from '../lib/colores'
import { segmentosDelMapa, ultimaDireccion } from '../lib/ip'

// Debajo de esta fracción del ancho el texto no entra; el bloque queda con su color y su tooltip.
const FRACCION_MINIMA_PARA_ETIQUETA = 0.07

interface Props {
  plan: PlanVlsm
  resaltada: number | null
  onResaltar: (indice: number | null) => void
}

export function MapaDirecciones({ plan, resaltada, onResaltar }: Props) {
  const segmentos = segmentosDelMapa(plan)
  const total = segmentos.reduce((suma, s) => suma + s.tamano, 0)
  const [inicioRed] = plan.red.split('/')

  return (
    <section className="tarjeta" aria-labelledby="titulo-mapa">
      <h2 id="titulo-mapa">Mapa de direcciones</h2>
      <p className="ayuda">Cada bloque ocupa el ancho proporcional a su tamaño. Pasa el cursor para ver el detalle.</p>
      <ol className="mapa">
        {segmentos.map((s) => {
          const fraccion = s.tamano / total
          const estilo = { flexGrow: s.tamano }
          if (s.tipo === 'libre') {
            return (
              <li key={s.cidr} className="bloque libre" style={estilo} aria-label={`Libre: ${s.cidr}`}
                title={`Libre: ${s.cidr}`} tabIndex={0}>
                {fraccion >= FRACCION_MINIMA_PARA_ETIQUETA && <span>libre</span>}
              </li>
            )
          }
          const { subred, indice } = s
          const cidr = `${subred.red}/${subred.prefijo}`
          const descripcion = `${subred.nombre}: ${cidr}, ${subred.hosts_utiles} hosts útiles`
          return (
            <li
              key={cidr}
              className="bloque"
              data-resaltado={resaltada === indice}
              style={{ ...estilo, backgroundColor: colorDeSubred(indice) }}
              aria-label={descripcion}
              title={descripcion}
              tabIndex={0}
              onMouseEnter={() => onResaltar(indice)}
              onMouseLeave={() => onResaltar(null)}
              onFocus={() => onResaltar(indice)}
              onBlur={() => onResaltar(null)}
            >
              {fraccion >= FRACCION_MINIMA_PARA_ETIQUETA && (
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
    </section>
  )
}
