import type { SubredAsignada } from '../dominio/vlsm'
import { useIdioma } from '../i18n/contexto'
import { colorDeSubred } from '../lib/colores'

interface Props {
  subredes: SubredAsignada[]
  resaltada: number | null
  onResaltar: (indice: number | null) => void
}

export function TablaSubredes({ subredes, resaltada, onResaltar }: Props) {
  const { t } = useIdioma()
  return (
    <section className="tarjeta" aria-labelledby="titulo-tabla">
      <h2 id="titulo-tabla">{t.tabla.titulo}</h2>
      <div className="tabla-desplazable" role="group" aria-labelledby="titulo-tabla" tabIndex={0}>
        <table aria-labelledby="titulo-tabla">
          <thead>
            <tr>
              <th scope="col">{t.tabla.nombre}</th>
              <th scope="col" className="num">{t.tabla.pedidos}</th>
              <th scope="col" className="num">{t.tabla.utiles}</th>
              <th scope="col">{t.tabla.red}</th>
              <th scope="col">{t.tabla.mascara}</th>
              <th scope="col">{t.tabla.rango}</th>
              <th scope="col">{t.tabla.broadcast}</th>
            </tr>
          </thead>
          <tbody>
            {subredes.map((s, i) => (
              <tr
                key={s.red}
                data-resaltada={resaltada === i}
                onMouseEnter={() => onResaltar(i)}
                onMouseLeave={() => onResaltar(null)}
              >
                <th scope="row">
                  <span className="muestra" style={{ backgroundColor: colorDeSubred(i) }} aria-hidden="true" />
                  {s.nombre}
                </th>
                <td className="num">{t.numero(s.hosts_solicitados)}</td>
                <td className="num">{t.numero(s.hosts_utiles)}</td>
                <td className="ip">{`${s.red}/${s.prefijo}`}</td>
                <td className="ip">{s.mascara}</td>
                <td className="ip rango">
                  <span>{s.primer_host}</span>
                  <span>
                    <span className="solo-lectores">{t.tabla.hasta}</span>
                    {s.ultimo_host}
                  </span>
                </td>
                <td className="ip">{s.broadcast}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
