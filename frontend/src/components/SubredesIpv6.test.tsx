import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { ProveedorIdioma } from '../i18n/ProveedorIdioma'
import type { PedidoIpv6 } from '../lib/enlace'
import { SubredesIpv6 } from './SubredesIpv6'

function Seccion({ inicial }: { inicial: PedidoIpv6 }) {
  const [pedido, setPedido] = useState(inicial)
  return <SubredesIpv6 pedido={pedido} onCambiar={setPedido} />
}

function mostrar(prefijo: string, nuevo: string, cantidad: string) {
  const usuario = userEvent.setup()
  render(
    <ProveedorIdioma>
      <Seccion inicial={{ prefijo, nuevo, cantidad }} />
    </ProveedorIdioma>,
  )
  return usuario
}

const filas = () => within(screen.getByRole('table', { name: 'Subredes IPv6' })).getAllByRole('row').slice(1)

describe('SubredesIpv6', () => {
  it('muestra las subredes y el total', () => {
    mostrar('2001:db8:acad::/48', '64', '4')

    expect(filas().map((f) => f.textContent)).toEqual([
      '12001:db8:acad::/64',
      '22001:db8:acad:1::/64',
      '32001:db8:acad:2::/64',
      '42001:db8:acad:3::/64',
    ])
    expect(screen.getByText('65.536 (2¹⁶)')).toBeInTheDocument()
    expect(screen.getByText(/Documentación/)).toBeInTheDocument()
    expect(screen.getByText('Se muestran las primeras 4 de 65.536.')).toBeInTheDocument()
  })

  it('avisa cuando hay más de 1024', () => {
    mostrar('2001:db8::/32', '64', '')

    expect(filas()).toHaveLength(1024)
    expect(screen.getByText('Se muestran las primeras 1.024 de 4.294.967.296.')).toBeInTheDocument()
  })

  it('si entran todas no avisa nada', () => {
    mostrar('2001:db8:acad::/62', '64', '')

    expect(filas()).toHaveLength(4)
    expect(screen.queryByText(/Se muestran las primeras/)).not.toBeInTheDocument()
  })

  it('calcula mientras se escribe y señala el campo con el error', async () => {
    const usuario = mostrar('2001:db8:acad::/48', '64', '4')

    await usuario.clear(screen.getByLabelText('Nuevo prefijo'))
    await usuario.type(screen.getByLabelText('Nuevo prefijo'), '4x0')
    expect(screen.getByLabelText('Nuevo prefijo')).toHaveValue('40')
    expect(screen.getByText('El nuevo prefijo va de /49 a /128.')).toBeInTheDocument()
    expect(screen.getByLabelText('Nuevo prefijo')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    await usuario.clear(screen.getByLabelText('Prefijo'))
    await usuario.type(screen.getByLabelText('Prefijo'), '2001:db8::')
    expect(screen.getByText('A «2001:db8::» le falta el prefijo. Escríbelo como 2001:db8:acad::/48.')).toBeInTheDocument()
    expect(screen.getByLabelText('Prefijo')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Nuevo prefijo')).toHaveAttribute('aria-invalid', 'false')
  })
})
