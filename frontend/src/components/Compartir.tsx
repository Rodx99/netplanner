import { useId } from 'react'
import { useIdioma } from '../i18n/contexto'
import { useCopiar } from '../lib/useCopiar'

/** Solo en pantallas táctiles: en la computadora es más útil tener el link copiado. */
const hayMenuDeCompartir = () => 'share' in navigator && window.matchMedia('(pointer: coarse)').matches

export function Compartir({ hash }: { hash: string }) {
  const { t } = useIdioma()
  const idLink = useId()
  const { estado, copiar } = useCopiar()
  const link = new URL(hash, window.location.href).href

  const compartir = async () => {
    if (hayMenuDeCompartir()) {
      try {
        await navigator.share({ title: t.documento, url: link })
        return
      } catch (e) {
        // Cerrar el menú sin elegir una app no es un error.
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    await copiar(link)
  }

  return (
    <section className="tarjeta compartir" aria-labelledby="titulo-compartir">
      <div>
        <h2 id="titulo-compartir">{t.compartir.titulo}</h2>
        <p className="ayuda">{t.compartir.ayuda}</p>
      </div>
      <div className="barra">
        <button type="button" className="boton-borde" onClick={compartir}>
          {t.compartir.boton}
        </button>
        <span className="ayuda" aria-live="polite">{estado === 'copiado' && t.compartir.copiado}</span>
      </div>
      {estado === 'fallo' && (
        <div className="campo">
          <label htmlFor={idLink}>{t.compartir.fallo}</label>
          <input
            id={idLink}
            aria-label={t.compartir.campo}
            className="ip"
            readOnly
            value={link}
            onFocus={(e) => e.target.select()}
          />
        </div>
      )}
    </section>
  )
}
