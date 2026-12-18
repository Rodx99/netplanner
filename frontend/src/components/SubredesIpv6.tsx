import { useId } from 'react'
import { intentar, type Fallo } from '../dominio/errores'
import { subdividirIpv6 } from '../dominio/ipv6'
import { useIdioma } from '../i18n/contexto'
import { LARGO_RED, quitarInvisibles, type PedidoIpv6 } from '../lib/enlace'

interface Props {
  pedido: PedidoIpv6
  onCambiar: (pedido: PedidoIpv6) => void
}

const LARGO_PREFIJO_NUEVO = 3
const LARGO_CANTIDAD = 4

/** Divide un prefijo IPv6 en subredes iguales mientras se escribe, como hace la API. */
export function SubredesIpv6({ pedido, onCambiar }: Props) {
  const { t } = useIdioma()
  const textos = t.ipv6
  const ids = { titulo: useId(), prefijo: useId(), nuevo: useId(), cantidad: useId(), error: useId() }
  const nuevo = pedido.nuevo === '' ? Number.NaN : Number(pedido.nuevo)
  const cantidad = pedido.cantidad === '' ? null : Number(pedido.cantidad)
  const { valor: plan, fallo } = intentar(() => subdividirIpv6(pedido.prefijo, nuevo, cantidad))
  const senalar = (esSuyo: boolean) =>
    esSuyo ? { 'aria-invalid': true, 'aria-describedby': ids.error } : { 'aria-invalid': false }
  const soloCifras = (texto: string, largo: number) => texto.replace(/\D/g, '').slice(0, largo)

  return (
    <section className="tarjeta seccion-ipv6" aria-labelledby={ids.titulo}>
      <div>
        <h2 id={ids.titulo}>{textos.titulo}</h2>
        <p className="ayuda">{textos.ayuda}</p>
      </div>
      <div className="campos-ipv6">
        <div className="campo">
          <label htmlFor={ids.prefijo}>{textos.prefijo}</label>
          <input
            id={ids.prefijo}
            className="ip"
            {...senalar(esDelPrefijo(fallo))}
            value={pedido.prefijo}
            onChange={(e) => onCambiar({ ...pedido, prefijo: quitarInvisibles(e.target.value) })}
            placeholder={textos.prefijoDeMuestra}
            maxLength={LARGO_RED}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
          />
        </div>
        <div className="campo">
          <label htmlFor={ids.nuevo}>{textos.nuevo}</label>
          <input
            id={ids.nuevo}
            {...senalar(fallo?.codigo === 'ipv6-nuevo-prefijo')}
            inputMode="numeric"
            value={pedido.nuevo}
            onChange={(e) => onCambiar({ ...pedido, nuevo: soloCifras(e.target.value, LARGO_PREFIJO_NUEVO) })}
            autoComplete="off"
          />
        </div>
        <div className="campo">
          <label htmlFor={ids.cantidad}>{textos.cantidad}</label>
          <input
            id={ids.cantidad}
            {...senalar(fallo?.codigo === 'ipv6-cantidad')}
            inputMode="numeric"
            value={pedido.cantidad}
            onChange={(e) => onCambiar({ ...pedido, cantidad: soloCifras(e.target.value, LARGO_CANTIDAD) })}
            placeholder={textos.cantidadDeMuestra}
            autoComplete="off"
          />
        </div>
      </div>

      {/* Educado y no urgente: cambia con cada tecla mientras la persona escribe. */}
      <div aria-live="polite">
        {fallo && (
          <p id={ids.error} className="error">
            {t.fallo(fallo)}
          </p>
        )}
      </div>

      {plan && (
        <>
          <dl className="resumen resumen-ipv6">
            <div>
              <dt>{textos.red}</dt>
              <dd className="ip">{plan.prefijo}</dd>
            </div>
            <div>
              <dt>{textos.tipo}</dt>
              <dd>{textos.tipos[plan.tipo]}</dd>
            </div>
            <div>
              <dt>{textos.total}</dt>
              <dd>{textos.totalValor(plan.totalSubredes, plan.nuevoPrefijo - Number(plan.prefijo.split('/')[1]))}</dd>
            </div>
          </dl>
          {plan.truncado && <p className="ayuda">{textos.truncado(plan.subredes.length, plan.totalSubredes)}</p>}
          <div className="tabla-desplazable" role="group" aria-labelledby={ids.titulo} tabIndex={0}>
            <table aria-label={textos.tabla}>
              <thead>
                <tr>
                  <th scope="col" className="num">
                    {textos.numero}
                  </th>
                  <th scope="col">{textos.subred}</th>
                </tr>
              </thead>
              <tbody>
                {plan.subredes.map((subred, i) => (
                  <tr key={subred}>
                    <td className="num">{t.numero(i + 1)}</td>
                    <td className="ip">{subred}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

function esDelPrefijo(fallo: Fallo | null): boolean {
  return fallo?.codigo === 'ipv6-sin-prefijo' || fallo?.codigo === 'ipv6-invalida'
}
