import { useId, useRef, useState, type FormEvent } from 'react'
import { useIdioma } from '../i18n/contexto'
import { LARGO_NOMBRE, LARGO_RED, SUBREDES_MAXIMAS, quitarInvisibles, type Ejercicio } from '../lib/enlace'

interface Fila {
  id: number
  nombre: string
  hosts: string
  /** Las que agrega la persona reciben el cursor al aparecer. */
  nueva?: boolean
}

interface Borrador {
  red: string
  filas: Fila[]
}

let siguienteId = 0
const crearFila = (datos: Omit<Fila, 'id'>): Fila => ({ id: siguienteId++, ...datos })

/** Acepta '192.168.10.0 255.255.255.0' y '192.168.10.0 / 24', que es como se copia de un enunciado. */
const normalizarRed = (texto: string) => texto.trim().split(/[\s/]+/).join('/')

const aEjercicio = ({ red, filas }: Borrador): Ejercicio => ({
  red: normalizarRed(red),
  subredes: filas.map(({ nombre, hosts }) => ({ nombre: nombre.trim(), hosts })),
})

interface Props {
  id: string
  inicial: Ejercicio
  esEjemplo: boolean
  onCambiar: (ejercicio: Ejercicio) => void
  onCalcular: (ejercicio: Ejercicio) => void
}

export function FormularioVlsm({ id, inicial, esEjemplo, onCambiar, onCalcular }: Props) {
  const { t } = useIdioma()
  const idRed = useId()
  const botonAgregar = useRef<HTMLButtonElement>(null)
  const [borrador, setBorrador] = useState<Borrador>(() => ({
    red: inicial.red,
    filas: inicial.subredes.map(crearFila),
  }))
  const { red, filas } = borrador

  const actualizar = (cambios: Partial<Borrador>) => {
    const nuevo = { ...borrador, ...cambios }
    setBorrador(nuevo)
    onCambiar(aEjercicio(nuevo))
  }
  const cambiarFila = (idFila: number, cambios: Partial<Fila>) =>
    actualizar({ filas: filas.map((f) => (f.id === idFila ? { ...f, ...cambios } : f)) })
  const quitar = (idFila: number) => {
    actualizar({ filas: filas.filter((f) => f.id !== idFila) })
    // El botón que tenía el foco desaparece; sin esto, el teclado vuelve al principio de la página.
    botonAgregar.current?.focus()
  }

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    onCalcular(aEjercicio(borrador))
  }

  return (
    <form id={id} className="tarjeta formulario" onSubmit={enviar} aria-labelledby="titulo-formulario">
      <div>
        <h2 id="titulo-formulario">{t.formulario.titulo}</h2>
        {esEjemplo && <p className="ayuda">{t.formulario.ayuda}</p>}
      </div>

      <div className="campo">
        <label htmlFor={idRed}>{t.formulario.red}</label>
        <input
          id={idRed}
          className="ip"
          value={red}
          onChange={(e) => actualizar({ red: e.target.value })}
          placeholder="192.168.10.0/24"
          required
          maxLength={LARGO_RED}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
        />
      </div>

      <fieldset className="subredes">
        <legend>{t.formulario.subredes}</legend>
        <div className="encabezado-filas" aria-hidden="true">
          <span>{t.formulario.nombre}</span>
          <span>{t.formulario.hosts}</span>
        </div>
        <ul>
          {filas.map((fila, i) => (
            <li key={fila.id} className="fila">
              <input
                aria-label={t.formulario.nombreDe(i + 1)}
                value={fila.nombre}
                onChange={(e) => cambiarFila(fila.id, { nombre: quitarInvisibles(e.target.value) })}
                required
                maxLength={LARGO_NOMBRE}
                autoComplete="off"
                autoFocus={fila.nueva}
              />
              <input
                aria-label={t.formulario.hostsDe(i + 1)}
                inputMode="numeric"
                value={fila.hosts}
                onChange={(e) => cambiarFila(fila.id, { hosts: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                required
                autoComplete="off"
              />
              <button
                type="button"
                className="boton-icono"
                onClick={() => quitar(fila.id)}
                disabled={filas.length === 1}
                aria-label={t.formulario.quitarA(fila.nombre, i + 1)}
                title={t.formulario.quitar}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
        <button
          ref={botonAgregar}
          type="button"
          className="boton-secundario"
          onClick={() => actualizar({ filas: [...filas, crearFila({ nombre: '', hosts: '', nueva: true })] })}
          disabled={filas.length >= SUBREDES_MAXIMAS}
        >
          {t.formulario.agregar}
        </button>
      </fieldset>

      <button type="submit" className="boton-principal">
        {t.formulario.calcular}
      </button>
    </form>
  )
}
