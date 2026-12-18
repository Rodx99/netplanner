import { useId } from 'react'
import type { Fallo } from '../dominio/errores'
import { useIdioma } from '../i18n/contexto'
import type { OpcionesOspf } from '../ios/ospf'
import { LARGO_OPCION } from '../lib/enlace'

interface Props {
  opciones: OpcionesOspf
  onCambiar: (opciones: OpcionesOspf) => void
  fallo: Fallo | null
  /** El párrafo del error, para que el campo culpable lo anuncie. */
  idError: string
}

const LARGO_PROCESO = 5

/** Las opciones de OSPF: el resto (las redes y las interfaces) sale del plan. */
export function PestanaOspf({ opciones, onCambiar, fallo, idError }: Props) {
  const { t } = useIdioma()
  const textos = t.configuracion.ospf
  const idRouterId = useId()
  const idProceso = useId()
  const senalar = (esSuyo: boolean) =>
    esSuyo ? { 'aria-invalid': true, 'aria-describedby': idError } : { 'aria-invalid': false }

  return (
    <div className="controles-equipo">
      <p className="ayuda">{textos.ayuda}</p>
      <div className="opciones">
        <div className="campo">
          <label htmlFor={idRouterId}>{textos.routerId}</label>
          <input
            id={idRouterId}
            className="ip"
            {...senalar(fallo?.codigo === 'router-id-invalido' || fallo?.codigo === 'router-id-cero')}
            inputMode="decimal"
            value={opciones.routerId}
            onChange={(e) => onCambiar({ ...opciones, routerId: e.target.value })}
            maxLength={LARGO_OPCION}
            autoComplete="off"
          />
        </div>
        <div className="campo">
          <label htmlFor={idProceso}>{textos.proceso}</label>
          <input
            id={idProceso}
            {...senalar(fallo?.codigo === 'ospf-proceso-invalido')}
            inputMode="numeric"
            value={opciones.proceso}
            onChange={(e) =>
              onCambiar({ ...opciones, proceso: e.target.value.replace(/\D/g, '').slice(0, LARGO_PROCESO) })
            }
            autoComplete="off"
          />
        </div>
      </div>
      <div className="casillas">
        <label className="casilla">
          <input
            type="checkbox"
            checked={opciones.pasivas}
            onChange={(e) => onCambiar({ ...opciones, pasivas: e.target.checked })}
          />
          {textos.pasivas}
        </label>
        <label className="casilla">
          <input
            type="checkbox"
            checked={opciones.rutaPorDefecto}
            onChange={(e) => onCambiar({ ...opciones, rutaPorDefecto: e.target.checked })}
          />
          {textos.rutaPorDefecto}
        </label>
      </div>
    </div>
  )
}
