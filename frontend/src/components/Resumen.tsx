import type { PlanVlsm } from '../api/vlsm'
import { formatearNumero } from '../lib/ip'

export function Resumen({ plan }: { plan: PlanVlsm }) {
  const total = plan.direcciones_usadas + plan.direcciones_libres
  const sobrantes = plan.subredes.reduce((suma, s) => suma + s.hosts_utiles - s.hosts_solicitados, 0)

  return (
    <section className="tarjeta" aria-labelledby="titulo-resumen">
      <h2 id="titulo-resumen" className="solo-lectores">Resumen</h2>
      <dl className="resumen">
        <div>
          <dt>Red</dt>
          <dd className="ip">{plan.red}</dd>
        </div>
        <div>
          <dt>Direcciones en uso</dt>
          <dd>{`${formatearNumero(plan.direcciones_usadas)} de ${formatearNumero(total)}`}</dd>
          <dd className="detalle">{formatearNumero(plan.porcentaje_uso)} %</dd>
        </div>
        <div>
          <dt>Libres para crecer</dt>
          <dd>{formatearNumero(plan.direcciones_libres)}</dd>
        </div>
        <div>
          <dt>Hosts de más</dt>
          <dd>{formatearNumero(sobrantes)}</dd>
          <dd className="detalle">por redondear a potencias de 2</dd>
        </div>
      </dl>
      {plan.espacio_libre.length > 0 && (
        <div className="libres">
          <h3>Bloques libres</h3>
          <ul>
            {plan.espacio_libre.map((cidr) => (
              <li key={cidr} className="ip">{cidr}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
