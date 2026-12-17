import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProveedorIdioma } from '../i18n/ProveedorIdioma'
import { simularPantalla } from '../test/setup'
import { Compartir } from './Compartir'

const HASH = '#red=10.0.0.0/24&s=50:Aula'

function mostrar() {
  const usuario = userEvent.setup()
  render(<ProveedorIdioma><Compartir hash={HASH} /></ProveedorIdioma>)
  return { usuario, boton: screen.getByRole('button', { name: 'Compartir este ejercicio' }) }
}

function simularMenuDelCelular(compartir: (datos: ShareData) => Promise<void>) {
  simularPantalla({ celular: true })
  Object.defineProperty(navigator, 'share', { value: vi.fn(compartir), configurable: true })
  return navigator.share
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'share')
})

describe('Compartir', () => {
  it('en la computadora copia el link completo', async () => {
    const { usuario, boton } = mostrar()

    await usuario.click(boton)

    expect(await screen.findByText('Link copiado')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(`http://localhost:3000/${HASH}`)
  })

  it('en el celular abre el menú para mandarlo por WhatsApp u otra app', async () => {
    const compartir = simularMenuDelCelular(async () => {})
    const { usuario, boton } = mostrar()

    await usuario.click(boton)

    expect(compartir).toHaveBeenCalledWith({ title: expect.stringContaining('NetPlanner'), url: `http://localhost:3000/${HASH}` })
    expect(screen.queryByText('Link copiado')).not.toBeInTheDocument()
  })

  it('cerrar ese menú sin elegir nada no es un error', async () => {
    simularMenuDelCelular(() => Promise.reject(new DOMException('cancelado', 'AbortError')))
    const { usuario, boton } = mostrar()

    await usuario.click(boton)

    expect(screen.queryByText('Link copiado')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Link del ejercicio')).not.toBeInTheDocument()
  })

  it('si el menú falla, copia el link', async () => {
    simularMenuDelCelular(() => Promise.reject(new DOMException('no', 'NotAllowedError')))
    const { usuario, boton } = mostrar()

    await usuario.click(boton)

    expect(await screen.findByText('Link copiado')).toBeInTheDocument()
  })

  it('si tampoco deja copiar, muestra el link para copiarlo a mano', async () => {
    const { usuario, boton } = mostrar()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new DOMException('no', 'NotAllowedError'))

    await usuario.click(boton)

    expect(await screen.findByLabelText('Link del ejercicio')).toHaveValue(`http://localhost:3000/${HASH}`)
  })
})
