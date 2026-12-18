import { useId, useRef, type KeyboardEvent } from 'react'
import { useIdioma } from '../i18n/contexto'
import type { Configuracion, Consejo } from '../ios/configuracion'
import { useCopiar } from '../lib/useCopiar'

const EQUIPOS = ['router', 'switch'] as const
export type Equipo = (typeof EQUIPOS)[number]

interface Props {
  configuracion: Configuracion
  /** Lo guarda la tarjeta: este bloque desaparece mientras una opción está mal escrita. */
  equipo: Equipo
  onElegir: (equipo: Equipo) => void
}

/** Las dos pestañas, el texto para pegar y los consejos de cada equipo. */
export function BloqueDeConfiguracion({ configuracion, equipo, onElegir }: Props) {
  const { t } = useIdioma()
  const id = useId()
  const codigo = useRef<HTMLPreElement>(null)
  const pestanas = useRef<Partial<Record<Equipo, HTMLButtonElement | null>>>({})
  const { estado, intentado, copiar } = useCopiar()
  const { texto, consejos } = configuracion[equipo]
  // "Copiado" habla del texto que se copió: si ahora se ve otro, ya no es cierto.
  const resultado = intentado === texto ? estado : 'quieto'

  const alPulsarTecla = (evento: KeyboardEvent) => {
    if (evento.key !== 'ArrowLeft' && evento.key !== 'ArrowRight') return
    const otro = equipo === 'router' ? 'switch' : 'router'
    onElegir(otro)
    pestanas.current[otro]?.focus()
  }

  const alCopiar = async () => {
    const copiado = await copiar(texto)
    if (!copiado && codigo.current) window.getSelection()?.selectAllChildren(codigo.current)
  }

  return (
    <div className="salida">
      <div className="barra">
        <div className="segmentos" role="tablist" aria-label={t.configuracion.equipo} onKeyDown={alPulsarTecla}>
          {EQUIPOS.map((e) => (
            <button
              key={e}
              ref={(boton) => {
                pestanas.current[e] = boton
              }}
              type="button"
              role="tab"
              id={`${id}-${e}`}
              aria-selected={e === equipo}
              aria-controls={`${id}-panel`}
              tabIndex={e === equipo ? 0 : -1}
              onClick={() => onElegir(e)}
            >
              {t.configuracion.equipos[e]}
            </button>
          ))}
        </div>
        <button type="button" className="boton-borde" onClick={alCopiar}>
          {resultado === 'copiado' ? t.configuracion.copiado : t.configuracion.copiar}
        </button>
      </div>
      <p className="ayuda" aria-live="polite">
        {resultado === 'fallo' ? t.configuracion.copiaFallida : t.configuracion.comoPegar[equipo]}
      </p>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${equipo}`}>
        <div className="codigo" role="region" aria-label={t.configuracion.bloqueDe[equipo]} tabIndex={0}>
          <pre ref={codigo}>{texto}</pre>
        </div>
        <h3>{t.configuracion.consejos}</h3>
        <ul className="consejos">
          {consejos.map((c) => (
            <li key={'nombre' in c ? `${c.codigo}-${c.nombre}` : c.codigo}>
              {t.consejo(c)}
              {c.codigo === 'puertos-de-acceso' && <PuertoDeAcceso consejo={c} />}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function PuertoDeAcceso({ consejo }: { consejo: Extract<Consejo, { codigo: 'puertos-de-acceso' }> }) {
  return (
    <pre className="codigo">
      {`interface fa0/1\n switchport mode access\n switchport access vlan ${consejo.vlan}`}
    </pre>
  )
}
