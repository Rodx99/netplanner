import { explicar, type Explicacion } from '../dominio/explicacion'
import type { SubredAsignada } from '../dominio/vlsm'
import { useIdioma } from '../i18n/contexto'
import { colorDeSubred } from '../lib/colores'

const PASOS = ['necesarias', 'bloque', 'prefijo', 'comienzo', 'resultado'] as const

interface Props {
  subredes: SubredAsignada[]
  onResaltar: (indice: number | null) => void
}

export function PasoAPaso({ subredes, onResaltar }: Props) {
  const { t } = useIdioma()
  return (
    <section className="tarjeta" aria-labelledby="titulo-pasos">
      <h2 id="titulo-pasos">{t.pasos.titulo}</h2>
      <p className="ayuda">{t.pasos.orden}</p>
      <div className="cuentas">
        {explicar(subredes).map((explicacion, i) => (
          <details
            key={`${explicacion.subred.red}/${explicacion.subred.prefijo}`}
            open={i === 0}
            onMouseEnter={() => onResaltar(i)}
            onMouseLeave={() => onResaltar(null)}
          >
            <summary>
              <svg className="flecha" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 6l6 6-6 6" />
              </svg>
              <span className="muestra" style={{ backgroundColor: colorDeSubred(i) }} aria-hidden="true" />
              <span className="nombre">{explicacion.subred.nombre}</span>
              <span className="ip">{`${explicacion.subred.red}/${explicacion.subred.prefijo}`}</span>
            </summary>
            <Cuenta explicacion={explicacion} />
          </details>
        ))}
      </div>
    </section>
  )
}

function Cuenta({ explicacion }: { explicacion: Explicacion }) {
  const { t } = useIdioma()
  return (
    <dl className="cuenta">
      {PASOS.map((paso) => (
        <div key={paso}>
          <dt>{t.pasos.etiquetas[paso]}</dt>
          <dd>{t.pasos[paso](explicacion)}</dd>
        </div>
      ))}
    </dl>
  )
}
