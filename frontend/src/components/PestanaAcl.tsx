import { useId } from 'react'
import type { Fallo, TipoAcl } from '../dominio/errores'
import type { SubredAsignada } from '../dominio/vlsm'
import { useIdioma } from '../i18n/contexto'
import { nuevaRegla, type Extremo, type OpcionesAcl, type Protocolo, type ReglaEditable } from '../ios/acl'
import { LARGO_OPCION } from '../lib/enlace'

interface Props {
  subredes: readonly SubredAsignada[]
  /** Las subinterfaces LAN del router, como sugerencias para aplicar la lista. */
  interfaces: readonly string[]
  opciones: OpcionesAcl
  onCambiar: (opciones: OpcionesAcl) => void
  fallo: Fallo | null
  idError: string
}

const PROTOCOLOS: Protocolo[] = ['ip', 'tcp', 'udp', 'icmp']
// Lo mismo que acepta la API en una lista.
const MAXIMO_DE_REGLAS = 200
const LARGO_NOMBRE = 32
const LARGO_PUERTO = 5

/** La lista se arma regla por regla: origen y destino salen del plan, son any o se escriben. */
export function PestanaAcl({ subredes, interfaces, opciones, onCambiar, fallo, idError }: Props) {
  const { t } = useIdioma()
  const textos = t.configuracion.acl
  const ids = { tipo: useId(), nombre: useId(), interfaz: useId(), direccion: useId(), sugerencias: useId() }
  const senalar = (esSuyo: boolean) =>
    esSuyo ? { 'aria-invalid': true, 'aria-describedby': idError } : { 'aria-invalid': false }
  const cambiarRegla = (i: number, cambios: Partial<ReglaEditable>) =>
    onCambiar({ ...opciones, reglas: opciones.reglas.map((r, j) => (j === i ? { ...r, ...cambios } : r)) })
  const extendida = opciones.tipo === 'extendida'

  return (
    <div className="controles-equipo">
      <p className="ayuda">{textos.ayuda}</p>
      <div className="opciones opciones-acl">
        <div className="campo">
          <label htmlFor={ids.tipo}>{textos.tipo}</label>
          <select
            id={ids.tipo}
            value={opciones.tipo}
            onChange={(e) => onCambiar({ ...opciones, tipo: e.target.value as TipoAcl })}
          >
            <option value="extendida">{textos.tipos.extendida}</option>
            <option value="estandar">{textos.tipos.estandar}</option>
          </select>
        </div>
        <div className="campo">
          <label htmlFor={ids.nombre}>{textos.nombre}</label>
          <input
            id={ids.nombre}
            {...senalar(fallo?.codigo === 'acl-nombre-invalido' || fallo?.codigo === 'acl-numero-fuera-de-rango')}
            value={opciones.nombre}
            onChange={(e) => onCambiar({ ...opciones, nombre: e.target.value })}
            maxLength={LARGO_NOMBRE}
            autoComplete="off"
          />
        </div>
        <div className="campo">
          <label htmlFor={ids.interfaz}>{textos.interfaz}</label>
          <input
            id={ids.interfaz}
            {...senalar(fallo?.codigo === 'acl-interfaz-invalida')}
            list={ids.sugerencias}
            value={opciones.interfaz}
            onChange={(e) => onCambiar({ ...opciones, interfaz: e.target.value })}
            placeholder={textos.interfazDeMuestra}
            maxLength={LARGO_OPCION}
            autoComplete="off"
          />
          <datalist id={ids.sugerencias}>
            {interfaces.map((i) => (
              <option key={i} value={i} />
            ))}
          </datalist>
        </div>
        <div className="campo">
          <label htmlFor={ids.direccion}>{textos.direccion}</label>
          <select
            id={ids.direccion}
            value={opciones.direccion}
            onChange={(e) => onCambiar({ ...opciones, direccion: e.target.value as 'in' | 'out' })}
          >
            <option value="in">{textos.direcciones.in}</option>
            <option value="out">{textos.direcciones.out}</option>
          </select>
        </div>
      </div>

      {opciones.reglas.length > 0 && (
        <ol className="reglas-acl">
          {opciones.reglas.map((regla, i) => (
            // Las reglas no tienen otra identidad que su lugar en la lista, que es también su orden en IOS.
            <li key={i} className="regla-acl">
              <div className="cabeza-regla">
                <span className="numero-regla">{textos.regla(i + 1)}</span>
                <button
                  type="button"
                  className="boton-borde quitar"
                  aria-label={textos.quitar(i + 1)}
                  onClick={() => onCambiar({ ...opciones, reglas: opciones.reglas.filter((_, j) => j !== i) })}
                >
                  ×
                </button>
              </div>
              <div className="campos-regla">
                <select
                  className="accion"
                  aria-label={textos.campoDe(textos.campos.accion, i + 1)}
                  value={regla.accion}
                  onChange={(e) => cambiarRegla(i, { accion: e.target.value as 'permit' | 'deny' })}
                >
                  <option value="permit">{textos.acciones.permit}</option>
                  <option value="deny">{textos.acciones.deny}</option>
                </select>
                {extendida && (
                  <select
                    aria-label={textos.campoDe(textos.campos.protocolo, i + 1)}
                    value={regla.protocolo}
                    onChange={(e) => cambiarRegla(i, { protocolo: e.target.value as Protocolo })}
                  >
                    {PROTOCOLOS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                )}
                <ElegirExtremo
                  etiqueta={textos.campoDe(textos.campos.origen, i + 1)}
                  etiquetaEscrita={textos.campoDe(textos.campos.escritoOrigen, i + 1)}
                  subredes={subredes}
                  valor={regla.origen}
                  onCambiar={(origen) => cambiarRegla(i, { origen })}
                />
                {extendida && (
                  <ElegirExtremo
                    etiqueta={textos.campoDe(textos.campos.destino, i + 1)}
                    etiquetaEscrita={textos.campoDe(textos.campos.escritoDestino, i + 1)}
                    subredes={subredes}
                    valor={regla.destino}
                    onCambiar={(destino) => cambiarRegla(i, { destino })}
                  />
                )}
                {extendida && (regla.protocolo === 'tcp' || regla.protocolo === 'udp') && (
                  <input
                    className="puerto"
                    aria-label={textos.campoDe(textos.campos.puerto, i + 1)}
                    inputMode="numeric"
                    value={regla.puerto}
                    onChange={(e) => cambiarRegla(i, { puerto: e.target.value.replace(/\D/g, '').slice(0, LARGO_PUERTO) })}
                    placeholder={textos.puertoDeMuestra}
                    autoComplete="off"
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        className="boton-borde"
        disabled={opciones.reglas.length >= MAXIMO_DE_REGLAS}
        onClick={() => onCambiar({ ...opciones, reglas: [...opciones.reglas, nuevaRegla(subredes)] })}
      >
        {textos.agregar}
      </button>
    </div>
  )
}

interface PropsExtremo {
  etiqueta: string
  etiquetaEscrita: string
  subredes: readonly SubredAsignada[]
  valor: Extremo
  onCambiar: (extremo: Extremo) => void
}

/** Una subred del plan, any o una dirección escrita a mano. */
function ElegirExtremo({ etiqueta, etiquetaEscrita, subredes, valor, onCambiar }: PropsExtremo) {
  const { t } = useIdioma()
  const textos = t.configuracion.acl
  const elegido = valor.tipo === 'subred' ? `subred:${valor.nombre}` : valor.tipo
  const quitada = valor.tipo === 'subred' && !subredes.some((s) => s.nombre === valor.nombre)

  const alElegir = (opcion: string) => {
    if (opcion === 'cualquiera') onCambiar({ tipo: 'cualquiera' })
    else if (opcion === 'escrita') onCambiar({ tipo: 'escrita', texto: '' })
    else onCambiar({ tipo: 'subred', nombre: opcion.slice('subred:'.length) })
  }

  return (
    <>
      <select className="extremo" aria-label={etiqueta} value={elegido} onChange={(e) => alElegir(e.target.value)}>
        {quitada && (
          <option value={elegido} disabled>
            {textos.subredQuitada(valor.nombre)}
          </option>
        )}
        {subredes.map((s) => (
          <option key={s.nombre} value={`subred:${s.nombre}`}>
            {textos.subred(s.nombre, `${s.red}/${s.prefijo}`)}
          </option>
        ))}
        <option value="cualquiera">{textos.cualquiera}</option>
        <option value="escrita">{textos.escribir}</option>
      </select>
      {valor.tipo === 'escrita' && (
        <input
          className="ip extremo"
          aria-label={etiquetaEscrita}
          inputMode="decimal"
          value={valor.texto}
          onChange={(e) => onCambiar({ tipo: 'escrita', texto: e.target.value })}
          placeholder={textos.direccionDeMuestra}
          maxLength={LARGO_OPCION}
          autoComplete="off"
        />
      )}
    </>
  )
}
