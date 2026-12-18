import { useEffect, useId, useReducer, useRef, useState } from 'react'
import { Compartir } from './components/Compartir'
import { FormularioVlsm } from './components/FormularioVlsm'
import { MapaDirecciones } from './components/MapaDirecciones'
import { MensajeError } from './components/MensajeError'
import { PasoAPaso } from './components/PasoAPaso'
import { Pie } from './components/Pie'
import { Resumen } from './components/Resumen'
import { SelectorIdioma } from './components/SelectorIdioma'
import { TablaSubredes } from './components/TablaSubredes'
import { TarjetaConfiguracion } from './components/TarjetaConfiguracion'
import { useIdioma } from './i18n/contexto'
import type { Ejercicio } from './lib/enlace'
import { estaDesactualizada, hashCompleto, hashDeLaSesion, reducir, sesionInicial } from './lib/sesion'

/** El mismo corte que usa la hoja de estilos para poner los resultados debajo del formulario. */
const UNA_COLUMNA = '(max-width: 860px)'

export default function App() {
  const { t } = useIdioma()
  const idFormulario = useId()
  const resultados = useRef<HTMLDivElement>(null)
  // "Actualizar plan" y "Volver al anterior" están en los resultados y desaparecen al usarlos: el foco tiene que
  // quedar ahí, no en el principio de la página.
  const enfocarResultados = useRef(false)
  const [sesion, despachar] = useReducer(reducir, null, () => sesionInicial(window.location.hash, t.ejemplo))
  const [resaltada, setResaltada] = useState<number | null>(null)
  const { valor: plan, fallo } = sesion.resultado
  const vieja = estaDesactualizada(sesion)
  const hash = hashDeLaSesion(sesion)
  const hashParaCompartir = hashCompleto(sesion)
  const listo = plan ? t.resultados.listo(plan.subredes.length, plan.porcentaje_uso) : ''
  // El aviso de otro ejercicio aparece ya escrito y no se anunciaría: lo dice esta línea, que siempre está.
  const estado = vieja ? t.resultados.viejo : [sesion.anterior ? t.resultados.otroEjercicio : '', listo].join(' ').trim()

  // Pegar otro link en la misma pestaña no recarga la página: solo avisa con este evento.
  useEffect(() => {
    const abrir = () => despachar({ tipo: 'abrir', hash: window.location.hash, ejemplo: t.ejemplo })
    window.addEventListener('hashchange', abrir)
    return () => window.removeEventListener('hashchange', abrir)
  }, [t])

  useEffect(() => despachar({ tipo: 'traducir', ejemplo: t.ejemplo }), [t])

  // La dirección de la página sigue al ejercicio: recargar o copiarla de la barra también lo conserva.
  useEffect(() => {
    if (hash === null) return
    try {
      window.history.replaceState(null, '', hash || window.location.pathname + window.location.search)
    } catch {
      // Safari tira un error si la dirección cambia muchas veces seguidas, por ejemplo con una tecla apretada.
      // La dirección se pone al día con el próximo cambio; la página no tiene por qué caerse.
    }
  }, [hash])

  useEffect(() => {
    if (!enfocarResultados.current) return
    enfocarResultados.current = false
    resultados.current?.focus({ preventScroll: true })
  }, [sesion.calculado])

  const volver = () => {
    enfocarResultados.current = true
    despachar({ tipo: 'volver' })
  }

  const calcular = (ejercicio: Ejercicio) => {
    enfocarResultados.current = resultados.current?.contains(document.activeElement) ?? false
    despachar({ tipo: 'calcular', ejercicio })
    setResaltada(null)
    if (window.matchMedia(UNA_COLUMNA).matches) resultados.current?.scrollIntoView()
  }

  return (
    <>
      <header className="cabecera">
        <h1>
          NetPlanner <span>· {t.cabecera.subtitulo}</span>
        </h1>
        <SelectorIdioma />
        <p>{t.cabecera.descripcion}</p>
      </header>
      <main className="disposicion">
        <FormularioVlsm
          key={sesion.numero}
          id={idFormulario}
          inicial={sesion.borrador}
          esEjemplo={sesion.calculado === sesion.ejemplo}
          onCambiar={(ejercicio) => despachar({ tipo: 'escribir', ejercicio })}
          onCalcular={calcular}
        />
        <div className="resultados" ref={resultados} tabIndex={-1}>
          {sesion.linkDanado && <MensajeError texto={t.resultados.linkDanado} />}
          {sesion.anterior && (
            <div className="aviso otro-ejercicio">
              <p>{t.resultados.otroEjercicio}</p>
              <button type="button" className="boton-borde" onClick={volver}>
                {t.resultados.volverAlAnterior}
              </button>
            </div>
          )}
          <div className={vieja ? 'aviso' : 'solo-lectores'}>
            <p role="status">{estado}</p>
            {vieja && (
              <button type="submit" form={idFormulario} className="boton-borde">
                {t.resultados.actualizar}
              </button>
            )}
          </div>
          {fallo && <MensajeError texto={t.fallo(fallo)} />}
          {plan && (
            <>
              <Resumen plan={plan} />
              <MapaDirecciones plan={plan} resaltada={resaltada} onResaltar={setResaltada} />
              <TablaSubredes subredes={plan.subredes} resaltada={resaltada} onResaltar={setResaltada} />
              <PasoAPaso subredes={plan.subredes} onResaltar={setResaltada} />
              <TarjetaConfiguracion
                key={sesion.numero}
                subredes={plan.subredes}
                opciones={sesion.opciones}
                onCambiar={(opciones) => despachar({ tipo: 'configurar', opciones })}
              />
              {hashParaCompartir !== null && <Compartir hash={hashParaCompartir} />}
            </>
          )}
        </div>
      </main>
      <Pie />
    </>
  )
}
