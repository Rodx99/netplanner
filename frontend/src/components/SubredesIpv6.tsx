import { memo, useDeferredValue, useId, useMemo } from 'react'
import { intentar, type Fallo } from '../dominio/errores'
import { subdividirIpv6, type PlanIpv6 } from '../dominio/ipv6'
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
  // Con 1024 filas, rehacer la tabla con cada tecla traba el campo en un celular lento: el campo se ve al instante
  // y la cuenta y la tabla se ponen al día enseguida, sin frenar lo que se escribe.
  const diferido = useDeferredValue(pedido)
  const desactualizada = diferido !== pedido
  const { valor: plan, fallo } = useMemo(() => calcular(diferido), [diferido])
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
          {/* El aviso de que se está poniendo al día va afuera: así la tabla no se dibuja de nuevo por él. */}
          <div aria-busy={desactualizada} data-desactualizada={desactualizada}>
            <TablaIpv6 plan={plan} idTitulo={ids.titulo} />
          </div>
        </>
      )}
    </section>
  )
}

function calcular(pedido: PedidoIpv6) {
  const nuevo = pedido.nuevo === '' ? Number.NaN : Number(pedido.nuevo)
  const cantidad = pedido.cantidad === '' ? null : Number(pedido.cantidad)
  return intentar(() => subdividirIpv6(pedido.prefijo, nuevo, cantidad))
}

interface PropsTabla {
  plan: PlanIpv6
  idTitulo: string
}

/** Aparte y con memo: una tecla no la vuelve a dibujar hasta que la cuenta nueva está lista. */
const TablaIpv6 = memo(function TablaIpv6({ plan, idTitulo }: PropsTabla) {
  const { t } = useIdioma()
  return (
    <div className="tabla-desplazable" role="group" aria-labelledby={idTitulo} tabIndex={0}>
      <table aria-label={t.ipv6.tabla}>
        <thead>
          <tr>
            <th scope="col" className="num">
              {t.ipv6.numero}
            </th>
            <th scope="col">{t.ipv6.subred}</th>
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
  )
})

function esDelPrefijo(fallo: Fallo | null): boolean {
  return fallo?.codigo === 'ipv6-sin-prefijo' || fallo?.codigo === 'ipv6-invalida'
}
