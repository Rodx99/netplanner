import { useId, useState } from 'react'
import { normalizarInterfaz } from '../dominio/interfaces'
import { useIdioma } from '../i18n/contexto'
import { LARGO_OPCION } from '../lib/enlace'

const OTRA = 'otra'

interface Props {
  etiqueta: string
  etiquetaDeOtra: string
  /** Interfaz que trae de fábrica cada modelo de Packet Tracer. */
  equipos: readonly { interfaz: string; modelos: string }[]
  valor: string
  idError?: string
  onCambiar: (valor: string) => void
}

/** Se elige por modelo, que es lo que el estudiante ve en Packet Tracer, o se escribe cualquier otra. */
export function SelectorInterfaz({ etiqueta, etiquetaDeOtra, equipos, valor, idError, onCambiar }: Props) {
  const { t } = useIdioma()
  const id = useId()
  const conocida = equipos.find((e) => e.interfaz === normalizarInterfaz(valor))
  const [escribeOtra, setEscribeOtra] = useState(!conocida)

  const elegir = (elegida: string) => {
    setEscribeOtra(elegida === OTRA)
    if (elegida !== OTRA) onCambiar(elegida)
  }

  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <select id={id} value={escribeOtra || !conocida ? OTRA : conocida.interfaz} onChange={(e) => elegir(e.target.value)}>
        {equipos.map(({ interfaz, modelos }) => (
          <option key={interfaz} value={interfaz}>{`${modelos}: ${interfaz}`}</option>
        ))}
        <option value={OTRA}>{t.configuracion.otraInterfaz}</option>
      </select>
      {(escribeOtra || !conocida) && (
        <input
          className="ip"
          aria-label={etiquetaDeOtra}
          aria-invalid={idError !== undefined}
          aria-describedby={idError}
          value={valor}
          onChange={(e) => onCambiar(e.target.value)}
          placeholder="g0/0/1"
          maxLength={LARGO_OPCION}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
        />
      )}
    </div>
  )
}
