import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { PlanVlsm } from './api/vlsm'

const plan: PlanVlsm = {
  red: '192.168.10.0/24',
  subredes: [
    { nombre: 'TI', hosts_solicitados: 100, hosts_utiles: 126, red: '192.168.10.0', prefijo: 25,
      mascara: '255.255.255.128', primer_host: '192.168.10.1', ultimo_host: '192.168.10.126',
      broadcast: '192.168.10.127' },
    { nombre: 'Ventas', hosts_solicitados: 50, hosts_utiles: 62, red: '192.168.10.128', prefijo: 26,
      mascara: '255.255.255.192', primer_host: '192.168.10.129', ultimo_host: '192.168.10.190',
      broadcast: '192.168.10.191' },
  ],
  direcciones_usadas: 192,
  direcciones_libres: 64,
  porcentaje_uso: 75,
  espacio_libre: ['192.168.10.192/26'],
}

function respuesta(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
}

afterEach(() => vi.unstubAllGlobals())

describe('App', () => {
  it('envía el formulario y muestra el plan en el mapa y la tabla', async () => {
    const fetch = vi.fn().mockResolvedValue(respuesta(plan))
    vi.stubGlobal('fetch', fetch)
    const usuario = userEvent.setup()
    render(<App />)

    await usuario.clear(screen.getByLabelText('Red'))
    await usuario.type(screen.getByLabelText('Red'), '192.168.10.0/24')
    await usuario.click(screen.getByRole('button', { name: 'Calcular plan' }))

    const tabla = await screen.findByRole('table')
    expect(within(tabla).getByText('TI')).toBeInTheDocument()
    expect(within(tabla).getByText('192.168.10.0/25')).toBeInTheDocument()
    expect(screen.getByText('192 de 256')).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: /Ventas: 192\.168\.10\.128\/26/ })).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: /Libre: 192\.168\.10\.192\/26/ })).toBeInTheDocument()

    const cuerpo = JSON.parse(fetch.mock.calls[0][1].body as string)
    expect(cuerpo.red).toBe('192.168.10.0/24')
    expect(cuerpo.requerimientos[0]).toEqual({ nombre: 'TI', hosts: 100 })
  })

  it('resalta la fila de la tabla al pasar por el bloque del mapa', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(plan)))
    const usuario = userEvent.setup()
    render(<App />)
    await usuario.click(screen.getByRole('button', { name: 'Calcular plan' }))

    const bloque = await screen.findByRole('listitem', { name: /^Ventas/ })
    const fila = screen.getByRole('row', { name: /Ventas/ })
    await usuario.hover(bloque)
    expect(fila).toHaveAttribute('data-resaltada', 'true')
    await usuario.unhover(bloque)
    expect(fila).toHaveAttribute('data-resaltada', 'false')
  })

  it('muestra el error de la API con el detalle de cada campo', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({
      title: 'Datos inválidos',
      detail: 'Revisa los campos indicados.',
      errores: [{ campo: 'requerimientos.1.hosts', mensaje: 'Input should be greater than or equal to 1' }],
    }, 400)))
    const usuario = userEvent.setup()
    render(<App />)

    await usuario.click(screen.getByRole('button', { name: 'Calcular plan' }))

    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('Revisa los campos indicados.')
    expect(alerta).toHaveTextContent('Subred 2 · Hosts')
  })

  it('avisa si la API no responde', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const usuario = userEvent.setup()
    render(<App />)

    await usuario.click(screen.getByRole('button', { name: 'Calcular plan' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con la API')
  })

  it('agrega y quita subredes del formulario', async () => {
    const usuario = userEvent.setup()
    render(<App />)
    const filas = () => screen.getAllByLabelText(/^Nombre de la subred/)
    const iniciales = filas().length

    await usuario.click(screen.getByRole('button', { name: 'Agregar subred' }))
    expect(filas()).toHaveLength(iniciales + 1)

    await usuario.click(screen.getByRole('button', { name: 'Quitar TI' }))
    expect(filas()).toHaveLength(iniciales)
    expect(screen.queryByDisplayValue('TI')).not.toBeInTheDocument()
  })

  it('no deja quitar la última subred', async () => {
    const usuario = userEvent.setup()
    render(<App />)

    while (screen.getAllByRole('button', { name: /^Quitar/ }).length > 1) {
      await usuario.click(screen.getAllByRole('button', { name: /^Quitar/ }).at(-1)!)
    }

    expect(screen.getByRole('button', { name: /^Quitar/ })).toBeDisabled()
  })

  it('envía lo que el usuario escribe en cada subred', async () => {
    const fetch = vi.fn().mockResolvedValue(respuesta(plan))
    vi.stubGlobal('fetch', fetch)
    const usuario = userEvent.setup()
    render(<App />)

    await usuario.clear(screen.getByLabelText('Nombre de la subred 1'))
    await usuario.type(screen.getByLabelText('Nombre de la subred 1'), 'Servidores')
    await usuario.clear(screen.getByLabelText('Hosts de la subred 1'))
    await usuario.type(screen.getByLabelText('Hosts de la subred 1'), '30')
    await usuario.click(screen.getByRole('button', { name: 'Calcular plan' }))

    const cuerpo = JSON.parse(fetch.mock.calls[0][1].body as string)
    expect(cuerpo.requerimientos[0]).toEqual({ nombre: 'Servidores', hosts: 30 })
  })

  it('resalta con el teclado y desde la tabla hacia el mapa', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(plan)))
    const usuario = userEvent.setup()
    render(<App />)
    await usuario.click(screen.getByRole('button', { name: 'Calcular plan' }))

    const bloqueTi = await screen.findByRole('listitem', { name: /^TI/ })
    const filaTi = screen.getByRole('row', { name: /TI/ })
    act(() => bloqueTi.focus())
    expect(filaTi).toHaveAttribute('data-resaltada', 'true')
    act(() => bloqueTi.blur())
    expect(filaTi).toHaveAttribute('data-resaltada', 'false')

    const bloqueVentas = screen.getByRole('listitem', { name: /^Ventas/ })
    await usuario.hover(screen.getByRole('row', { name: /Ventas/ }))
    expect(bloqueVentas).toHaveAttribute('data-resaltado', 'true')
    await usuario.unhover(screen.getByRole('row', { name: /Ventas/ }))
    expect(bloqueVentas).toHaveAttribute('data-resaltado', 'false')
  })

  it('al recalcular descarta la respuesta anterior sin mostrar error', async () => {
    const fetch = vi.fn()
      .mockImplementationOnce((_url: string, init: RequestInit) => new Promise((_resolver, rechazar) => {
        init.signal?.addEventListener('abort', () => rechazar(new DOMException('cancelada', 'AbortError')))
      }))
      .mockResolvedValueOnce(respuesta(plan))
    vi.stubGlobal('fetch', fetch)
    render(<App />)
    const boton = screen.getByRole('button', { name: 'Calcular plan' })

    boton.closest('form')!.requestSubmit()
    boton.closest('form')!.requestSubmit()

    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Calcular plan' })).toBeEnabled()
  })

  it('muestra un error genérico ante una falla inesperada', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('no es json', { status: 200 })))
    const usuario = userEvent.setup()
    render(<App />)

    await usuario.click(screen.getByRole('button', { name: 'Calcular plan' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Ocurrió un error inesperado.')
  })
})
