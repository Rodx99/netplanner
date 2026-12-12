import { useId, useState, type FormEvent } from 'react'
import type { VlsmRequest } from '../api/vlsm'

interface Fila {
  id: number
  nombre: string
  hosts: string
}

const EJEMPLO: Omit<Fila, 'id'>[] = [
  { nombre: 'TI', hosts: '100' },
  { nombre: 'Ventas', hosts: '50' },
  { nombre: 'Gerencia', hosts: '20' },
  { nombre: 'Enlace-R1-R2', hosts: '2' },
]
const PATRON_NOMBRE = '[A-Za-z0-9][A-Za-z0-9_.\\-]{0,31}'

let siguienteId = 0
const nuevaFila = (datos: Omit<Fila, 'id'> = { nombre: '', hosts: '' }): Fila => ({ id: siguienteId++, ...datos })

interface Props {
  cargando: boolean
  onCalcular: (peticion: VlsmRequest) => void
}

export function FormularioVlsm({ cargando, onCalcular }: Props) {
  const idRed = useId()
  const [red, setRed] = useState('192.168.10.0/24')
  const [filas, setFilas] = useState<Fila[]>(() => EJEMPLO.map((f) => nuevaFila(f)))

  const cambiar = (id: number, campo: 'nombre' | 'hosts', valor: string) =>
    setFilas((actuales) => actuales.map((f) => (f.id === id ? { ...f, [campo]: valor } : f)))
  const quitar = (id: number) => setFilas((actuales) => actuales.filter((f) => f.id !== id))
  const agregar = () => setFilas((actuales) => [...actuales, nuevaFila()])

  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    onCalcular({
      red: red.trim(),
      requerimientos: filas.map((f) => ({ nombre: f.nombre.trim(), hosts: Number(f.hosts) })),
    })
  }

  return (
    <form className="tarjeta formulario" onSubmit={enviar} aria-labelledby="titulo-formulario">
      <h2 id="titulo-formulario">Red y subredes</h2>

      <label className="campo" htmlFor={idRed}>
        <span>Red</span>
        <input
          id={idRed}
          className="ip"
          value={red}
          onChange={(e) => setRed(e.target.value)}
          placeholder="192.168.10.0/24"
          required
          maxLength={50}
          spellCheck={false}
          autoComplete="off"
        />
      </label>

      <fieldset className="subredes">
        <legend>Subredes que necesitas</legend>
        <div className="encabezado-filas" aria-hidden="true">
          <span>Nombre</span>
          <span>Hosts</span>
        </div>
        <ul>
          {filas.map((fila, i) => (
            <li key={fila.id} className="fila">
              <input
                aria-label={`Nombre de la subred ${i + 1}`}
                value={fila.nombre}
                onChange={(e) => cambiar(fila.id, 'nombre', e.target.value)}
                placeholder="Ventas"
                required
                pattern={PATRON_NOMBRE}
                title="Letras, números, guion, punto o guion bajo; sin espacios (máximo 32)."
              />
              <input
                aria-label={`Hosts de la subred ${i + 1}`}
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={fila.hosts}
                onChange={(e) => cambiar(fila.id, 'hosts', e.target.value)}
                placeholder="50"
                required
              />
              <button
                type="button"
                className="boton-icono"
                onClick={() => quitar(fila.id)}
                disabled={filas.length === 1}
                aria-label={`Quitar ${fila.nombre || `subred ${i + 1}`}`}
                title="Quitar"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="boton-secundario" onClick={agregar} disabled={filas.length >= 256}>
          Agregar subred
        </button>
      </fieldset>

      <button type="submit" className="boton-principal" disabled={cargando} aria-busy={cargando}>
        {cargando ? 'Calculando…' : 'Calcular plan'}
      </button>
    </form>
  )
}
