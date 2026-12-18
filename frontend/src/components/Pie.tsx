import { useIdioma } from '../i18n/contexto'

// Lo pone el flujo que publica la página, con la dirección del repositorio donde corre.
const REPOSITORIO: string | undefined = import.meta.env.VITE_REPOSITORIO

export function Pie() {
  const { t } = useIdioma()
  return (
    <footer className="pie ayuda">
      <p>{t.pie.privacidad}</p>
      <p>
        {t.pie.autor} {REPOSITORIO && <a href={REPOSITORIO}>{t.pie.codigo}</a>}
      </p>
      <p>{t.pie.aviso}</p>
    </footer>
  )
}
