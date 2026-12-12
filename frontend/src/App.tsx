import { useRef, useState } from 'react'
import { calcularVlsm, ErrorDeApi, type PlanVlsm, type VlsmRequest } from './api/vlsm'
import { FormularioVlsm } from './components/FormularioVlsm'
import { MapaDirecciones } from './components/MapaDirecciones'
import { MensajeError } from './components/MensajeError'
import { Resumen } from './components/Resumen'
import { TablaSubredes } from './components/TablaSubredes'

export default function App() {
  const [plan, setPlan] = useState<PlanVlsm | null>(null)
  const [error, setError] = useState<ErrorDeApi | null>(null)
  const [cargando, setCargando] = useState(false)
  const [resaltada, setResaltada] = useState<number | null>(null)
  const pendiente = useRef<AbortController | null>(null)

  const calcular = async (peticion: VlsmRequest) => {
    // Si el usuario vuelve a calcular antes de recibir respuesta, la anterior ya no importa.
    pendiente.current?.abort()
    const control = new AbortController()
    pendiente.current = control
    setCargando(true)
    setError(null)
    try {
      setPlan(await calcularVlsm(peticion, control.signal))
      setResaltada(null)
    } catch (e) {
      if (control.signal.aborted) return
      setPlan(null)
      setError(e instanceof ErrorDeApi ? e : new ErrorDeApi('Ocurrió un error inesperado.'))
    } finally {
      if (pendiente.current === control) setCargando(false)
    }
  }

  return (
    <>
      <header className="cabecera">
        <h1>
          NetPlanner <span>· Plan VLSM</span>
        </h1>
        <p>Reparte una red IPv4 entre tus subredes, de la más grande a la más chica, sin desperdiciar bloques.</p>
      </header>
      <main className="disposicion">
        <FormularioVlsm cargando={cargando} onCalcular={calcular} />
        <div className="resultados" aria-live="polite">
          {error && <MensajeError error={error} />}
          {plan && (
            <>
              <Resumen plan={plan} />
              <MapaDirecciones plan={plan} resaltada={resaltada} onResaltar={setResaltada} />
              <TablaSubredes subredes={plan.subredes} resaltada={resaltada} onResaltar={setResaltada} />
            </>
          )}
          {!plan && !error && (
            <div className="tarjeta vacio">
              <p>Completa la red y las subredes que necesitas, y pulsa <strong>Calcular plan</strong>.</p>
              <p className="ayuda">El formulario ya trae un ejemplo para probar.</p>
            </div>
          )}
        </div>
      </main>
    </>
  )
}
