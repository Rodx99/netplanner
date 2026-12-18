import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { planificarVlsm } from '../dominio/vlsm'
import { ProveedorIdioma } from '../i18n/ProveedorIdioma'
import { OPCIONES_INICIALES } from '../ios/configuracion'
import { TarjetaConfiguracion } from './TarjetaConfiguracion'

function Tarjeta({ pedidos }: { pedidos: [string, number][] }) {
  const [opciones, setOpciones] = useState(OPCIONES_INICIALES)
  const { subredes } = planificarVlsm('192.168.10.0/24', pedidos.map(([nombre, hosts]) => ({ nombre, hosts })))
  return <TarjetaConfiguracion subredes={subredes} opciones={opciones} onCambiar={setOpciones} />
}

function mostrar(...pedidos: [string, number][]) {
  const usuario = userEvent.setup()
  render(<ProveedorIdioma><Tarjeta pedidos={pedidos.length ? pedidos : [['TI', 100], ['Ventas', 50], ['R1-R2', 2]]} /></ProveedorIdioma>)
  return usuario
}

const router = () => screen.getByLabelText('Configuración del router')

describe('TarjetaConfiguracion', () => {
  it('muestra el router primero y el switch en la otra pestaña, también con las flechas', async () => {
    const usuario = mostrar()
    expect(router()).toHaveTextContent('encapsulation dot1Q 10')

    await usuario.click(screen.getByRole('tab', { name: 'Switch' }))
    expect(screen.getByLabelText('Configuración del switch')).toHaveTextContent('switchport mode trunk')
    expect(screen.getByText(/switchport access vlan 10/)).toBeInTheDocument()

    await usuario.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Router' })).toHaveFocus()
    expect(router()).toBeInTheDocument()
  })

  it('editar estando en Switch no vuelve al router, y Copiar copia el switch', async () => {
    const usuario = mostrar()
    await usuario.click(screen.getByRole('button', { name: 'Copiar' }))
    await usuario.click(screen.getByRole('tab', { name: 'Switch' }))
    expect(screen.getByRole('button', { name: 'Copiar' })).toBeInTheDocument()

    await usuario.clear(screen.getByLabelText('VLAN de Ventas'))
    await usuario.type(screen.getByLabelText('VLAN de Ventas'), '35')
    expect(screen.getByRole('tab', { name: 'Switch' })).toHaveAttribute('aria-selected', 'true')

    await usuario.click(screen.getByRole('button', { name: 'Copiar' }))
    const copiado = await navigator.clipboard.readText()
    expect(copiado).toContain('vlan 35\n name Ventas\n')
    expect(copiado).not.toContain('encapsulation')
  })

  it('cambiar una VLAN cambia la configuración', async () => {
    const usuario = mostrar()

    await usuario.clear(screen.getByLabelText('VLAN de Ventas'))
    await usuario.type(screen.getByLabelText('VLAN de Ventas'), '35x')

    expect(screen.getByLabelText('VLAN de Ventas')).toHaveValue('35')
    expect(router()).toHaveTextContent('interface GigabitEthernet0/0/0.35')
  })

  it('con una VLAN repetida dice cuál y no deja copiar nada', async () => {
    const usuario = mostrar()

    await usuario.clear(screen.getByLabelText('VLAN de Ventas'))
    await usuario.type(screen.getByLabelText('VLAN de Ventas'), '10')

    const error = screen.getByText('«TI» y «Ventas» tienen la misma VLAN, la 10. Cambia una de las dos.')
    expect(error.closest('[aria-live="polite"]')).not.toBeNull()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('VLAN de Ventas')).toBeInvalid()
    expect(screen.getByLabelText('VLAN de TI')).toBeValid()
    expect(screen.queryByRole('button', { name: 'Copiar' })).not.toBeInTheDocument()
  })

  it('se elige la interfaz por el modelo del equipo o se escribe otra', async () => {
    const usuario = mostrar()

    await usuario.selectOptions(screen.getByLabelText('Interfaz del router'), 'GigabitEthernet0/0')
    expect(router()).toHaveTextContent('interface GigabitEthernet0/0.10')

    await usuario.selectOptions(screen.getByLabelText('Interfaz del router'), 'Otra interfaz…')
    const otra = screen.getByLabelText('Otra interfaz del router')
    await usuario.clear(otra)
    expect(otra).toBeInvalid()
    await usuario.type(otra, 'g0/0/1')
    expect(otra).toBeValid()
    expect(router()).toHaveTextContent('interface GigabitEthernet0/0/1.10')
  })

  it('agrega el DNS a todos los pools y saca el consejo', async () => {
    const usuario = mostrar()
    expect(screen.getByText(/^Sin DNS/)).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('DNS (opcional)'), '8.8.8.8')

    expect(router().textContent?.match(/dns-server 8\.8\.8\.8/g)).toHaveLength(2)
    expect(screen.queryByText(/^Sin DNS/)).not.toBeInTheDocument()
  })

  it('avisa que las VLAN extendidas necesitan el modo transparente', async () => {
    const usuario = mostrar()
    await usuario.click(screen.getByRole('tab', { name: 'Switch' }))
    expect(screen.queryByText(/vtp mode transparent/)).not.toBeInTheDocument()

    await usuario.clear(screen.getByLabelText('VLAN de TI'))
    await usuario.type(screen.getByLabelText('VLAN de TI'), '2000')

    expect(screen.getByText(/vtp mode transparent/)).toBeInTheDocument()
  })

  it('muestra las dos direcciones de cada enlace, sin VLAN', () => {
    mostrar()

    expect(screen.getByText(/«R1-R2»: 192\.168\.10\.193 en un router y 192\.168\.10\.194 en el otro/)).toBeInTheDocument()
    expect(screen.queryByLabelText('VLAN de R1-R2')).not.toBeInTheDocument()
  })

  it('si todo son enlaces lo explica en vez de mostrar un bloque vacío', () => {
    mostrar(['R1-R2', 2], ['R2-R3', 2])

    expect(screen.getByText(/no hay VLAN que configurar/)).toBeInTheDocument()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })

  it('copia el bloque que se está viendo', async () => {
    const usuario = mostrar()

    await usuario.click(screen.getByRole('button', { name: 'Copiar' }))

    expect(await screen.findByRole('button', { name: 'Copiado' })).toBeInTheDocument()
    const copiado = await navigator.clipboard.readText()
    expect(copiado).toMatch(/^! Generado por NetPlanner\nenable\nconfigure terminal\n/)
    expect(copiado).toMatch(/\nend\n$/)
  })

  it('si el navegador no deja copiar, selecciona el texto y lo dice', async () => {
    const usuario = mostrar()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new DOMException('no', 'NotAllowedError'))

    await usuario.click(screen.getByRole('button', { name: 'Copiar' }))

    expect(await screen.findByText(/no dejó copiar/)).toBeInTheDocument()
    expect(window.getSelection()?.toString()).toContain('configure terminal')
  })

  it('la casilla del 3560 agrega dot1q al switch y saca el consejo de ISL', async () => {
    const usuario = mostrar()
    await usuario.click(screen.getByRole('tab', { name: 'Switch' }))
    const deSwitch = () => screen.getByLabelText('Configuración del switch')
    expect(deSwitch()).not.toHaveTextContent('switchport trunk encapsulation dot1q')
    expect(screen.getByText(/otro que también admite ISL/)).toBeInTheDocument()

    expect(screen.getByRole('option', { name: '2960, 3560: GigabitEthernet0/1' })).toBeInTheDocument()
    await usuario.click(screen.getByRole('checkbox', { name: 'Mi switch es un 3560 (o admite ISL)' }))

    expect(deSwitch()).toHaveTextContent('switchport trunk encapsulation dot1q switchport mode trunk')
    expect(screen.queryByText(/otro que también admite ISL/)).not.toBeInTheDocument()
    expect(screen.getByText(/es un 2960 o un 2950/)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Switch' })).toHaveAttribute('aria-selected', 'true')
  })
})
