import { useEffect, useId, useReducer, useRef, useState } from 'react'
import { Compartir } from './components/Compartir'
import { FormularioVlsm } from './components/FormularioVlsm'
import { MapaDirecciones } from './components/MapaDirecciones'
import { MensajeError } from './components/MensajeError'
import { PasoAPaso } from './components/PasoAPaso'
import { Practica } from './components/Practica'
import { Pie } from './components/Pie'
import { Resumen } from './components/Resumen'
import { SelectorHerramienta } from './components/SelectorHerramienta'
import { SelectorIdioma } from './components/SelectorIdioma'
import { SelectorModo } from './components/SelectorModo'
import { SubredesIpv6 } from './components/SubredesIpv6'
import { TablaSubredes } from './components/TablaSubredes'
import { TarjetaConfiguracion } from './components/TarjetaConfiguracion'
import { useIdioma } from './i18n/contexto'
import type { Ejercicio } from './lib/enlace'
import { crearAleatorio, ejercicioAlAzar } from './practica/azar'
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
  const practicando = sesion.modo === 'practicar'
  // Practicando, el plan se ve recién cuando la persona pide las respuestas.
  const conPlanVisible = !practicando || sesion.revelado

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

  const sortear = () => {
    const [semilla] = crypto.getRandomValues(new Uint32Array(1))
    enfocarResultados.current = true
    despachar({ tipo: 'azar', ejercicio: ejercicioAlAzar(crearAleatorio(semilla), t.practica.nombres) })
    setResaltada(null)
    // Igual que al calcular: en el celular la tarjeta con la red nueva queda arriba, a la vista.
    if (window.matchMedia(UNA_COLUMNA).matches) resultados.current?.scrollIntoView()
  }

  // Un ejercicio que llegó por la dirección se puede deshacer desde las dos herramientas.
  const otroEjercicio = sesion.anterior && (
    <div className="aviso otro-ejercicio">
      <p>{t.resultados.otroEjercicio}</p>
      <button type="button" className="boton-borde" onClick={volver}>
        {t.resultados.volverAlAnterior}
      </button>
    </div>
  )

  return (
    <>
      <header className="cabecera">
        <h1>
          NetPlanner <span>· {sesion.herramienta === 'ipv6' ? t.cabecera.subtituloIpv6 : t.cabecera.subtitulo}</span>
        </h1>
        <SelectorHerramienta
          herramienta={sesion.herramienta}
          onCambiar={(herramienta) => despachar({ tipo: 'elegirHerramienta', herramienta })}
        />
        <SelectorIdioma />
        <p>{sesion.herramienta === 'ipv6' ? t.cabecera.descripcionIpv6 : t.cabecera.descripcion}</p>
      </header>
      {sesion.herramienta === 'ipv6' ? (
        <main className="disposicion-ipv6">
          {sesion.linkDanado && <MensajeError texto={t.resultados.linkDanado} />}
          {otroEjercicio}
          {/* El aviso aparece ya escrito y no se anunciaría: lo dice esta línea, que siempre está. */}
          <p role="status" className="solo-lectores">
            {sesion.anterior ? t.resultados.otroEjercicio : ''}
          </p>
          <SubredesIpv6 pedido={sesion.ipv6} onCambiar={(pedido) => despachar({ tipo: 'pedirIpv6', pedido })} />
          {hashParaCompartir !== null && <Compartir hash={hashParaCompartir} />}
        </main>
      ) : (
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
            {otroEjercicio}
            <div className={vieja ? 'aviso' : 'solo-lectores'}>
              <p role="status">{estado}</p>
              {vieja && (
                <button type="submit" form={idFormulario} className="boton-borde">
                  {t.resultados.actualizar}
                </button>
              )}
            </div>
            <SelectorModo modo={sesion.modo} onCambiar={(modo) => despachar({ tipo: 'cambiarModo', modo })} />
            {fallo && <MensajeError texto={t.fallo(fallo)} />}
            {plan && (
              <>
                {practicando && (
                  <Practica
                    key={`${sesion.numero}-${JSON.stringify(sesion.calculado)}`}
                    red={plan.red}
                    subredes={plan.subredes}
                    respuestas={sesion.respuestas}
                    revelado={sesion.revelado}
                    comprobacion={sesion.comprobacion}
                    onResponder={(indice, respuesta) => despachar({ tipo: 'responder', indice, respuesta })}
                    onComprobar={() => despachar({ tipo: 'comprobar' })}
                    onRevelar={() => despachar({ tipo: 'revelar' })}
                    onAzar={sortear}
                  />
                )}
                {conPlanVisible && (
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
                  </>
                )}
                {hashParaCompartir !== null && <Compartir hash={hashParaCompartir} />}
              </>
            )}
          </div>
        </main>
      )}
      <Pie />
    </>
  )
}
