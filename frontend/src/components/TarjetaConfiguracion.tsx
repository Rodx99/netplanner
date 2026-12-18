import { useId, useState } from 'react'
import { intentar, type Fallo } from '../dominio/errores'
import type { SubredAsignada } from '../dominio/vlsm'
import { useIdioma } from '../i18n/contexto'
import { configurarAcl, OPCIONES_ACL_INICIALES } from '../ios/acl'
import { configurar, enlacesDe, filasVlan, subinterfacesLan, type OpcionesConfig } from '../ios/configuracion'
import { configurarOspf, OPCIONES_OSPF_INICIALES } from '../ios/ospf'
import { colorDeSubred } from '../lib/colores'
import { LARGO_OPCION } from '../lib/enlace'
import { BloqueDeConfiguracion, type Equipo } from './BloqueDeConfiguracion'
import { PestanaAcl } from './PestanaAcl'
import { PestanaOspf } from './PestanaOspf'
import { SelectorInterfaz } from './SelectorInterfaz'

const ROUTERS = [
  { interfaz: 'GigabitEthernet0/0/0', modelos: '4331, 4321' },
  { interfaz: 'GigabitEthernet0/0', modelos: '2911, 2901, 1941' },
  { interfaz: 'FastEthernet0/0', modelos: '2811, 1841' },
]
const SWITCHES = [
  { interfaz: 'GigabitEthernet0/1', modelos: '2960, 3560' },
  { interfaz: 'FastEthernet0/24', modelos: '2950' },
]

interface Props {
  subredes: SubredAsignada[]
  opciones: OpcionesConfig
  onCambiar: (opciones: OpcionesConfig) => void
}

export function TarjetaConfiguracion({ subredes, opciones, onCambiar }: Props) {
  const { t } = useIdioma()
  const textos = t.configuracion
  const idError = useId()
  const idDns = useId()
  const idErrorOspf = useId()
  const idErrorAcl = useId()
  const [equipo, setEquipo] = useState<Equipo>('router')
  // OSPF y la ACL no viajan en el link: viven mientras se ve este ejercicio.
  const [opcionesOspf, setOpcionesOspf] = useState(OPCIONES_OSPF_INICIALES)
  const [opcionesAcl, setOpcionesAcl] = useState(OPCIONES_ACL_INICIALES)
  const filas = filasVlan(subredes, opciones.vlans)
  const enlaces = enlacesDe(subredes)
  const { valor: configuracion, fallo } = intentar(() => configurar(subredes, opciones, textos.comentario))
  const ospf = intentar(() => configurarOspf(subredes, opciones, opcionesOspf, textos.comentario))
  const acl = intentar(() => configurarAcl(subredes, opcionesAcl, textos.comentario))
  const interfacesLan = configuracion ? subinterfacesLan(subredes, opciones) : []
  /** Lo que necesita un campo para señalarse como el culpable del error. */
  const senalar = (esSuyo: boolean) =>
    esSuyo ? { 'aria-invalid': true, 'aria-describedby': idError } : { 'aria-invalid': false }

  return (
    <section className="tarjeta configuracion" aria-labelledby="titulo-configuracion">
      <div>
        <h2 id="titulo-configuracion">{textos.titulo}</h2>
        <p className="ayuda">{filas.length > 0 ? textos.ayuda : textos.soloEnlaces}</p>
      </div>

      {filas.length > 0 && (
        <>
          <div className="vlans">
            <div className="encabezado-filas" aria-hidden="true">
              <span>{textos.subred}</span>
              <span>{textos.vlan}</span>
              <span>{textos.gateway}</span>
            </div>
            <ul>
              {filas.map(({ subred, indice, valor }) => (
                <li key={subred.nombre} className="fila">
                  <span className="nombre">
                    <span className="muestra" style={{ backgroundColor: colorDeSubred(indice) }} aria-hidden="true" />
                    {subred.nombre}
                  </span>
                  <input
                    aria-label={textos.vlanDe(subred.nombre)}
                    {...senalar(esDeLaVlan(fallo, subred.nombre))}
                    inputMode="numeric"
                    value={valor}
                    onChange={(e) =>
                      onCambiar({
                        ...opciones,
                        vlans: new Map(opciones.vlans).set(subred.nombre, e.target.value.replace(/\D/g, '').slice(0, 4)),
                      })
                    }
                    autoComplete="off"
                  />
                  <span className="ip">{subred.primer_host}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="opciones">
            <SelectorInterfaz
              etiqueta={textos.interfaces.router}
              etiquetaDeOtra={textos.otras.router}
              equipos={ROUTERS}
              valor={opciones.router}
              idError={esDeLaInterfaz(fallo, 'router') ? idError : undefined}
              onCambiar={(router) => onCambiar({ ...opciones, router })}
            />
            <div className="con-casilla">
              <SelectorInterfaz
                etiqueta={textos.interfaces.troncal}
                etiquetaDeOtra={textos.otras.troncal}
                equipos={SWITCHES}
                valor={opciones.troncal}
                idError={esDeLaInterfaz(fallo, 'troncal') ? idError : undefined}
                onCambiar={(troncal) => onCambiar({ ...opciones, troncal })}
              />
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={opciones.dot1q}
                  onChange={(e) => onCambiar({ ...opciones, dot1q: e.target.checked })}
                />
                {textos.dot1q}
              </label>
            </div>
            <div className="campo">
              <label htmlFor={idDns}>{textos.dns}</label>
              <input
                id={idDns}
                className="ip"
                {...senalar(fallo?.codigo === 'dns-invalido')}
                inputMode="decimal"
                value={opciones.dns}
                onChange={(e) => onCambiar({ ...opciones, dns: e.target.value })}
                placeholder={textos.dnsDeMuestra}
                maxLength={LARGO_OPCION}
                autoComplete="off"
              />
            </div>
          </div>

          {/* Educado y no urgente: cambia con cada tecla mientras la persona escribe. */}
          <div aria-live="polite">
            {fallo && (
              <p id={idError} className="error">
                {t.fallo(fallo)}
              </p>
            )}
          </div>
          {configuracion && (
            <BloqueDeConfiguracion
              equipo={equipo}
              onElegir={setEquipo}
              paneles={{
                router: { bloque: configuracion.router },
                switch: { bloque: configuracion.switch },
                ospf: {
                  bloque: ospf.valor,
                  controles: (
                    <PestanaOspf
                      opciones={opcionesOspf}
                      onCambiar={setOpcionesOspf}
                      fallo={ospf.fallo}
                      idError={idErrorOspf}
                    />
                  ),
                  aviso: ospf.fallo && (
                    <p id={idErrorOspf} className="error">
                      {t.fallo(ospf.fallo)}
                    </p>
                  ),
                },
                acl: {
                  bloque: acl.valor,
                  controles: (
                    <PestanaAcl
                      subredes={subredes}
                      interfaces={interfacesLan}
                      opciones={opcionesAcl}
                      onCambiar={setOpcionesAcl}
                      fallo={acl.fallo}
                      idError={idErrorAcl}
                    />
                  ),
                  aviso:
                    acl.fallo?.codigo === 'acl-sin-reglas' ? (
                      <p className="ayuda">{textos.acl.vacia}</p>
                    ) : (
                      acl.fallo && (
                        <p id={idErrorAcl} className="error">
                          {t.fallo(acl.fallo)}
                        </p>
                      )
                    ),
                },
              }}
            />
          )}
        </>
      )}

      {enlaces.length > 0 && (
        <div>
          <h3>{textos.enlaces}</h3>
          <ul className="consejos">
            {enlaces.map((e) => (
              <li key={e.nombre}>{textos.enlace(e)}</li>
            ))}
          </ul>
          <p className="ayuda">{textos.reglaDeEnlaces}</p>
        </div>
      )}
    </section>
  )
}

function esDeLaVlan(fallo: Fallo | null, nombre: string): boolean {
  return fallo !== null && fallo.codigo.startsWith('vlan-') && 'nombre' in fallo && fallo.nombre === nombre
}

function esDeLaInterfaz(fallo: Fallo | null, campo: 'router' | 'troncal'): boolean {
  return fallo !== null && 'campo' in fallo && fallo.campo === campo
}
