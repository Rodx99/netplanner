import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { useIdioma } from '../i18n/contexto'
import type { Bloque, Consejo } from '../ios/configuracion'
import { useCopiar } from '../lib/useCopiar'

const EQUIPOS = ['router', 'switch', 'ospf', 'acl'] as const
export type Equipo = (typeof EQUIPOS)[number]

/** Lo que muestra una pestaña: sus opciones, un aviso si no se puede armar y el texto para pegar. */
export interface Panel {
  bloque: Bloque | null
  controles?: ReactNode
  aviso?: ReactNode
}

interface Props {
  paneles: Record<Equipo, Panel>
  /** Lo guarda la tarjeta: este bloque desaparece mientras una opción está mal escrita. */
  equipo: Equipo
  onElegir: (equipo: Equipo) => void
}

/** Las pestañas, el texto para pegar y los consejos de cada una. */
export function BloqueDeConfiguracion({ paneles, equipo, onElegir }: Props) {
  const { t } = useIdioma()
  const id = useId()
  const codigo = useRef<HTMLPreElement>(null)
  const pestanas = useRef<Partial<Record<Equipo, HTMLButtonElement | null>>>({})
  const { estado, intentado, copiar } = useCopiar()
  const { bloque, controles, aviso } = paneles[equipo]
  const texto = bloque?.texto ?? null
  // "Copiado" habla del texto que se copió: si ahora se ve otro, ya no es cierto.
  const resultado = texto !== null && intentado === texto ? estado : 'quieto'

  const alPulsarTecla = (evento: KeyboardEvent) => {
    const paso = { ArrowRight: 1, ArrowLeft: -1 }[evento.key]
    if (paso === undefined) return
    const otro = EQUIPOS[(EQUIPOS.indexOf(equipo) + paso + EQUIPOS.length) % EQUIPOS.length]
    onElegir(otro)
    pestanas.current[otro]?.focus()
  }

  const alCopiar = async () => {
    if (texto === null) return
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
        <button type="button" className="boton-borde" onClick={alCopiar} disabled={texto === null}>
          {resultado === 'copiado' ? t.configuracion.copiado : t.configuracion.copiar}
        </button>
      </div>
      <p className="ayuda" aria-live="polite">
        {resultado === 'fallo' ? t.configuracion.copiaFallida : t.configuracion.comoPegar[equipo]}
      </p>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${equipo}`} className="panel-equipo">
        {controles}
        {/* Educado y no urgente: cambia con cada tecla mientras la persona escribe. */}
        <div aria-live="polite">{aviso}</div>
        {bloque && (
          <>
            <div className="codigo" role="region" aria-label={t.configuracion.bloqueDe[equipo]} tabIndex={0}>
              <pre ref={codigo}>{bloque.texto}</pre>
            </div>
            {bloque.consejos.length > 0 && (
              <>
                <h3>{t.configuracion.consejos}</h3>
                <ul className="consejos">
                  {bloque.consejos.map((c) => (
                    <li key={JSON.stringify(c)}>
                      {t.consejo(c)}
                      {c.codigo === 'puertos-de-acceso' && <PuertoDeAcceso consejo={c} />}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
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
