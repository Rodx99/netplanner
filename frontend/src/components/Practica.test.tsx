import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { ProveedorIdioma } from '../i18n/ProveedorIdioma'
import { simularPantalla } from '../test/setup'

// Ventas, 50 hosts: 192.168.10.0/26, hosts de .1 a .62 y broadcast .63.
const VENTAS = '#red=192.168.10.0/24&s=50:Ventas&modo=practica'

function abrir(hash: string) {
  window.history.replaceState(null, '', `/${hash}`)
  const usuario = userEvent.setup()
  render(<ProveedorIdioma><App /></ProveedorIdioma>)
  return usuario
}

const tabla = () => screen.queryByRole('table', { name: 'Subredes asignadas' })
const campo = (nombre: string) => screen.getByLabelText(`${nombre} de Ventas`)

describe('modo práctica', () => {
  it('oculta el mapa y la tabla hasta ver las respuestas', () => {
    abrir(VENTAS)

    expect(screen.getByRole('button', { name: 'Practicar' })).toHaveAttribute('aria-pressed', 'true')
    expect(tabla()).not.toBeInTheDocument()
    expect(screen.queryByRole('listitem', { name: /Ventas: 192\.168\.10\.0\/26/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Configuración para Packet Tracer' })).not.toBeInTheDocument()
    expect(screen.queryByText('192.168.10.0/26')).not.toBeInTheDocument()
    expect(campo('Red con prefijo')).toHaveValue('')
  })

  it('comprobar marca cada campo bien o mal, con un texto y no solo con un color', async () => {
    const usuario = abrir(VENTAS)
    await usuario.type(campo('Red con prefijo'), '192.168.10.0 255.255.255.192')
    await usuario.type(campo('Broadcast'), '192.168.10.127')

    await usuario.click(screen.getByRole('button', { name: 'Comprobar' }))

    expect(campo('Red con prefijo')).toHaveAttribute('aria-invalid', 'false')
    expect(campo('Red con prefijo')).toHaveAccessibleDescription('Bien')
    expect(campo('Broadcast')).toHaveAttribute('aria-invalid', 'true')
    expect(campo('Broadcast')).toHaveAccessibleDescription('Revisa este dato')
    expect(campo('Primer host')).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('1 de 4 bien')).toBeInTheDocument()
  })

  it('al cambiar un dato ya comprobado, su marca se va hasta volver a comprobar', async () => {
    const usuario = abrir(VENTAS)
    await usuario.type(campo('Broadcast'), '192.168.10.127')
    await usuario.click(screen.getByRole('button', { name: 'Comprobar' }))

    await usuario.clear(campo('Broadcast'))
    await usuario.type(campo('Broadcast'), '192.168.10.63')

    expect(campo('Broadcast')).not.toHaveAttribute('aria-invalid', 'true')
    expect(campo('Broadcast')).not.toHaveAccessibleDescription()
    await usuario.click(screen.getByRole('button', { name: 'Comprobar' }))
    expect(campo('Broadcast')).toHaveAccessibleDescription('Bien')
  })

  it('la marca dice qué revisar cuando el error es típico', async () => {
    const usuario = abrir(VENTAS)
    await usuario.type(campo('Red con prefijo'), '192.168.10.0')
    await usuario.type(campo('Último host'), '192.168.10.63')

    await usuario.click(screen.getByRole('button', { name: 'Comprobar' }))

    expect(campo('Red con prefijo')).toHaveAccessibleDescription('Falta el prefijo o la máscara')
    expect(campo('Último host')).toHaveAccessibleDescription('Esa es la de broadcast')
  })

  it('las marcas siguen al pasar a resolver y volver a practicar', async () => {
    const usuario = abrir(VENTAS)
    await usuario.type(campo('Broadcast'), '192.168.10.63')
    await usuario.click(screen.getByRole('button', { name: 'Comprobar' }))

    await usuario.click(screen.getByRole('button', { name: 'Resolver' }))
    await usuario.click(screen.getByRole('button', { name: 'Practicar' }))

    expect(campo('Broadcast')).toHaveAccessibleDescription('Bien')
    expect(screen.getByText('1 de 4 bien')).toBeInTheDocument()
  })

  it('cada comprobación se vuelve a anunciar, aunque dé lo mismo que la anterior', async () => {
    const usuario = abrir(VENTAS)
    const estado = () => within(screen.getByRole('region', { name: 'Practica la cuenta' })).getByRole('status')
    await usuario.click(screen.getByRole('button', { name: 'Comprobar' }))
    const primero = estado().firstElementChild

    await usuario.click(screen.getByRole('button', { name: 'Comprobar' }))

    expect(estado().firstElementChild).toHaveTextContent('0 de 4 bien')
    expect(estado().firstElementChild).not.toBe(primero)
  })

  it('muestra la red que hay que dividir', () => {
    abrir(VENTAS)

    expect(screen.getByRole('region', { name: 'Practica la cuenta' })).toHaveTextContent('Red a dividir: 192.168.10.0/24')
  })

  it('ver respuestas deja el teclado en el aviso de las respuestas, que el lector lee', async () => {
    const usuario = abrir(VENTAS)

    await usuario.click(screen.getByRole('button', { name: 'Ver respuestas' }))

    expect(screen.getByText(/Abajo están las respuestas/)).toHaveFocus()
  })

  it('en el celular, ejercicio al azar lleva la vista a los resultados', async () => {
    simularPantalla({ celular: true })
    const usuario = abrir(VENTAS)

    await usuario.click(screen.getByRole('button', { name: 'Ejercicio al azar' }))

    expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce()
  })

  it('ver respuestas muestra el plan completo', async () => {
    const usuario = abrir(VENTAS)

    await usuario.click(screen.getByRole('button', { name: 'Ver respuestas' }))

    expect(tabla()).toHaveTextContent('192.168.10.0/26')
    expect(screen.getByRole('heading', { name: 'Configuración para Packet Tracer' })).toBeInTheDocument()
  })

  it('resolver muestra todo y al volver a practicar sigue lo que se escribió', async () => {
    const usuario = abrir(VENTAS)
    await usuario.type(campo('Primer host'), '192.168.10.1')

    await usuario.click(screen.getByRole('button', { name: 'Resolver' }))
    expect(tabla()).toBeInTheDocument()
    expect(screen.queryByLabelText('Primer host de Ventas')).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Practicar' }))
    expect(campo('Primer host')).toHaveValue('192.168.10.1')
  })

  it('ejercicio al azar arma uno nuevo, lo pone en el formulario y empieza sin respuestas', async () => {
    const usuario = abrir(VENTAS)
    await usuario.type(campo('Primer host'), '192.168.10.1')

    await usuario.click(screen.getByRole('button', { name: 'Ejercicio al azar' }))

    expect((screen.getByLabelText('Red', { exact: true }) as HTMLInputElement).value).toMatch(/^192\.168\.\d{1,3}\.0\/24$/)
    expect(screen.getAllByLabelText(/^Primer host de /).every((c) => (c as HTMLInputElement).value === '')).toBe(true)
    expect(tabla()).not.toBeInTheDocument()
    expect(window.location.hash).toMatch(/&modo=practica$/)
  })
})
