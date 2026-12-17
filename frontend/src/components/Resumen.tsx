import type { PlanVlsm } from '../dominio/vlsm'
import { useIdioma } from '../i18n/contexto'

export function Resumen({ plan }: { plan: PlanVlsm }) {
  const { t } = useIdioma()
  const total = plan.direcciones_usadas + plan.direcciones_libres
  const sobrantes = plan.subredes.reduce((suma, s) => suma + s.hosts_utiles - s.hosts_solicitados, 0)

  return (
    <section className="tarjeta" aria-labelledby="titulo-resumen">
      <h2 id="titulo-resumen" className="solo-lectores">{t.resumen.titulo}</h2>
      <dl className="resumen">
        <div>
          <dt>{t.resumen.red}</dt>
          <dd className="ip">{plan.red}</dd>
        </div>
        <div>
          <dt>{t.resumen.enUso}</dt>
          <dd>{t.resumen.de(plan.direcciones_usadas, total)}</dd>
          <dd className="detalle">{t.resumen.porcentaje(plan.porcentaje_uso)}</dd>
        </div>
        <div>
          <dt>{t.resumen.libres}</dt>
          <dd>{t.numero(plan.direcciones_libres)}</dd>
        </div>
        <div>
          <dt>{t.resumen.sobrantes}</dt>
          <dd>{t.numero(sobrantes)}</dd>
          <dd className="detalle">{t.resumen.porRedondeo}</dd>
        </div>
      </dl>
      {plan.espacio_libre.length > 0 && (
        <div className="libres">
          <h3>{t.resumen.bloques}</h3>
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
