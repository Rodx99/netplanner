import type { SubredAsignada } from '../api/vlsm'
import { colorDeSubred } from '../lib/colores'

interface Props {
  subredes: SubredAsignada[]
  resaltada: number | null
  onResaltar: (indice: number | null) => void
}

export function TablaSubredes({ subredes, resaltada, onResaltar }: Props) {
  return (
    <section className="tarjeta" aria-labelledby="titulo-tabla">
      <h2 id="titulo-tabla">Subredes asignadas</h2>
      <div className="tabla-desplazable">
        <table>
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col" className="num">Pedidos</th>
              <th scope="col" className="num">Útiles</th>
              <th scope="col">Red</th>
              <th scope="col">Máscara</th>
              <th scope="col">Rango utilizable</th>
              <th scope="col">Broadcast</th>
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
                <td className="num">{s.hosts_solicitados}</td>
                <td className="num">{s.hosts_utiles}</td>
                <td className="ip">{`${s.red}/${s.prefijo}`}</td>
                <td className="ip">{s.mascara}</td>
                <td className="ip rango">
                  <span>{s.primer_host}</span>
                  <span>
                    <span className="solo-lectores">hasta </span>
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
