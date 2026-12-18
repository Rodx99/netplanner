import { useEffect, useId, useRef, type FormEvent } from 'react'
import type { SubredAsignada } from '../dominio/vlsm'
import { useIdioma } from '../i18n/contexto'
import { colorDeSubred } from '../lib/colores'
import type { Comprobacion } from '../lib/sesion'
import { corregir, pista, RESPUESTA_VACIA, type Respuesta } from '../practica/corregir'

const CAMPOS = ['red', 'primer', 'ultimo', 'broadcast'] as const
type Campo = (typeof CAMPOS)[number]
const LARGO_RESPUESTA = 40

interface Props {
  /** La red que hay que dividir: en el celular el formulario queda lejos, arriba. */
  red: string
  subredes: SubredAsignada[]
  respuestas: Respuesta[]
  revelado: boolean
  /** Lo escrito al tocar "Comprobar": si un campo cambia después, pierde su marca hasta volver a comprobar. */
  comprobacion: Comprobacion | null
  onResponder: (indice: number, respuesta: Respuesta) => void
  onComprobar: () => void
  onRevelar: () => void
  onAzar: () => void
}

/** Cada subred del plan, en su orden, con cuatro campos para escribir la cuenta y comprobarla. */
export function Practica(props: Props) {
  const { red, subredes, respuestas, revelado, comprobacion, onResponder, onComprobar, onRevelar, onAzar } = props
  const { t } = useIdioma()
  const textos = t.practica
  const id = useId()
  // "Ver respuestas" desaparece al usarlo: el teclado pasa al aviso, que además el lector de pantalla lee.
  const avisoRevelado = useRef<HTMLParagraphElement>(null)
  const enfocarAviso = useRef(false)
  useEffect(() => {
    if (!revelado || !enfocarAviso.current) return
    enfocarAviso.current = false
    avisoRevelado.current?.focus()
  }, [revelado])
  const respuesta = (i: number) => respuestas[i] ?? RESPUESTA_VACIA
  const comprobadas = comprobacion?.respuestas
  const notas = comprobadas && subredes.map((subred, i) => corregir(subred, comprobadas[i] ?? RESPUESTA_VACIA))
  const bien = notas ? notas.flatMap((nota) => CAMPOS.filter((c) => nota[c] === 'bien')).length : 0

  const notaDe = (i: number, campo: Campo) => {
    if (!notas || !comprobadas) return null
    const alComprobar = (comprobadas[i] ?? RESPUESTA_VACIA)[campo]
    return alComprobar === respuesta(i)[campo] ? notas[i][campo] : null
  }

  const comprobar = (evento: FormEvent) => {
    evento.preventDefault()
    onComprobar()
  }

  const textoDeLaNota = (subred: SubredAsignada, i: number, campo: Campo, nota: 'bien' | 'mal') => {
    if (nota === 'bien') return textos.bien
    const motivo = pista(subred, campo, respuesta(i)[campo])
    return motivo === null ? textos.mal : textos.pistas[motivo]
  }

  return (
    <section className="tarjeta practica" aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`}>{textos.titulo}</h2>
      <p className="ayuda">{textos.ayuda}</p>
      <p className="red-practica">
        {textos.redADividir} <strong className="ip">{red}</strong>
      </p>
      <form onSubmit={comprobar} noValidate>
        <ol className="subredes-practica">
          {subredes.map((subred, i) => (
            <li key={subred.nombre}>
              <fieldset>
                <legend>
                  <span className="muestra" style={{ backgroundColor: colorDeSubred(i) }} aria-hidden="true" />
                  {subred.nombre} <span className="hosts">· {textos.hosts(subred.hosts_solicitados)}</span>
                </legend>
                <div className="campos-practica">
                  {CAMPOS.map((campo) => {
                    const nota = notaDe(i, campo)
                    const marcada = nota === 'bien' || nota === 'mal'
                    const idCampo = `${id}-${i}-${campo}`
                    return (
                      <div className="campo" key={campo}>
                        <label htmlFor={idCampo}>{textos.campos[campo]}</label>
                        <input
                          id={idCampo}
                          className="ip"
                          aria-label={textos.campoDe(textos.campos[campo], subred.nombre)}
                          aria-invalid={nota === 'mal'}
                          aria-describedby={marcada ? `${idCampo}-nota` : undefined}
                          value={respuesta(i)[campo]}
                          onChange={(e) => onResponder(i, { ...respuesta(i), [campo]: e.target.value })}
                          maxLength={LARGO_RESPUESTA}
                          autoComplete="off"
                          autoCapitalize="off"
                          spellCheck={false}
                        />
                        {marcada && (
                          <span id={`${idCampo}-nota`} className={`nota ${nota}`}>
                            <span aria-hidden="true">{nota === 'bien' ? '✓ ' : '✗ '}</span>
                            {textoDeLaNota(subred, i, campo, nota)}
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              </fieldset>
            </li>
          ))}
        </ol>
        <div className="acciones-practica">
          <button type="submit" className="boton-principal">
            {textos.comprobar}
          </button>
          {!revelado && (
            <button
              type="button"
              className="boton-borde"
              onClick={() => {
                enfocarAviso.current = true
                onRevelar()
              }}
            >
              {textos.verRespuestas}
            </button>
          )}
          <button type="button" className="boton-borde" onClick={onAzar}>
            {textos.azar}
          </button>
        </div>
        <p className="resultado-practica" role="status">
          {/* Un elemento nuevo en cada comprobación: así se anuncia otra vez aunque el texto sea el mismo. */}
          {notas && comprobacion && (
            <span key={comprobacion.vez}>{textos.resultado(bien, subredes.length * CAMPOS.length)}</span>
          )}
        </p>
        {revelado && (
          <p ref={avisoRevelado} className="ayuda" tabIndex={-1}>
            {textos.revelado}
          </p>
        )}
      </form>
    </section>
  )
}
