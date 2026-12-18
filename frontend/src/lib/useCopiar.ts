import { useEffect, useRef, useState } from 'react'

const DURACION_DEL_AVISO = 2500

export type EstadoDeCopia = 'quieto' | 'copiado' | 'fallo'

/**
 * Copia al portapapeles y cuenta cómo salió. `intentado` es el texto del último intento, para que quien muestra
 * "Copiado" pueda comprobar que habla del texto que está a la vista. `copiar` devuelve false si no se pudo.
 */
export function useCopiar() {
  const [{ estado, intentado }, setResultado] = useState<{ estado: EstadoDeCopia; intentado: string | null }>({
    estado: 'quieto',
    intentado: null,
  })
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(reloj.current), [])

  const copiar = async (texto: string): Promise<boolean> => {
    clearTimeout(reloj.current)
    try {
      await navigator.clipboard.writeText(texto)
    } catch {
      // Permiso negado, o página abierta sin HTTPS: ahí navigator.clipboard ni existe.
      setResultado({ estado: 'fallo', intentado: texto })
      return false
    }
    setResultado({ estado: 'copiado', intentado: texto })
    reloj.current = setTimeout(() => setResultado({ estado: 'quieto', intentado: null }), DURACION_DEL_AVISO)
    return true
  }

  return { estado, intentado, copiar }
}
