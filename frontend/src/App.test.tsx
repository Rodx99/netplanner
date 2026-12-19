import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { ProveedorIdioma } from './i18n/ProveedorIdioma'
import { simularIdiomas, simularPantalla } from './test/setup'

function abrir(hash = '') {
  window.history.replaceState(null, '', `/${hash}`)
  const usuario = userEvent.setup()
  render(<ProveedorIdioma><App /></ProveedorIdioma>)
  return usuario
}

const calcular = () => screen.getByRole('button', { name: 'Calcular plan' })
const tabla = () => screen.getByRole('table', { name: 'Subredes asignadas' })

async function reemplazar(usuario: ReturnType<typeof userEvent.setup>, etiqueta: string, texto: string) {
  await usuario.clear(screen.getByLabelText(etiqueta))
  await usuario.type(screen.getByLabelText(etiqueta), texto)
}

describe('resolver un ejercicio', () => {
  it('al abrir la página ya se ve el ejemplo resuelto', () => {
    abrir()

    expect(within(tabla()).getByText('192.168.10.0/25')).toBeInTheDocument()
    expect(screen.getByText('228 de 256')).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: /Ventas: 192\.168\.10\.128\/26/ })).toBeInTheDocument()
    expect(screen.getByRole('listitem', { name: /Libre: 192\.168\.10\.240\/28/ })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('calcula lo que escribe la persona, aunque el nombre lleve espacios y acentos', async () => {
    const usuario = abrir()

    await reemplazar(usuario, 'Nombre de la subred 1', 'Sala de computación')
    await reemplazar(usuario, 'Hosts de la subred 1', '30')
    await usuario.click(calcular())

    const fila = within(tabla()).getByRole('row', { name: /Sala de computación/ })
    expect(within(fila).getByText('192.168.10.64/27')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Plan calculado: 4 subredes')
  })

  it.each(['10.5.0.0 255.255.0.0', ' 10.5.0.0 / 16 ', '10.5.0.0/16'])('entiende la red escrita como "%s"', async (red) => {
    const usuario = abrir()

    await reemplazar(usuario, 'Red', red)
    await usuario.keyboard('{Enter}')

    expect(within(tabla()).getByText('10.5.0.0/25')).toBeInTheDocument()
  })

  it('en los hosts solo entran números', async () => {
    const usuario = abrir()

    await reemplazar(usuario, 'Hosts de la subred 1', '1.0e-0x')

    expect(screen.getByLabelText('Hosts de la subred 1')).toHaveValue('100')
  })

  it('dice por qué no se puede y qué red alcanzaría', async () => {
    const usuario = abrir()

    await reemplazar(usuario, 'Hosts de la subred 1', '300')
    await usuario.click(calcular())

    expect(screen.getByRole('alert')).toHaveTextContent('No alcanza: el plan ocupa 612 direcciones y 192.168.10.0/24 tiene 256.')
    expect(screen.getByRole('alert')).toHaveTextContent('/22')
    expect(screen.queryByRole('table', { name: 'Subredes asignadas' })).not.toBeInTheDocument()
  })

  it('avisa que falta el prefijo', async () => {
    const usuario = abrir()

    await reemplazar(usuario, 'Red', '192.168.10.0')
    await usuario.click(calcular())

    expect(screen.getByRole('alert')).toHaveTextContent(
      'A «192.168.10.0» le falta el prefijo o la máscara. Escríbela como 192.168.1.0/24.',
    )
  })

  it('avisa si el plan quedó viejo y se puede actualizar desde el aviso', async () => {
    const usuario = abrir()
    expect(screen.queryByText(/este plan es del anterior/)).not.toBeInTheDocument()

    await reemplazar(usuario, 'Hosts de la subred 2', '20')
    expect(screen.getByText(/este plan es del anterior/)).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Actualizar plan' }))
    expect(screen.queryByText(/este plan es del anterior/)).not.toBeInTheDocument()
    expect(within(tabla()).getByText('192.168.10.128/27')).toBeInTheDocument()
  })

  it('después de "Actualizar plan" el foco queda en los resultados', async () => {
    const usuario = abrir()
    await reemplazar(usuario, 'Hosts de la subred 2', '20')
    const resultados = screen.getByText(/este plan es del anterior/).closest('.resultados')

    screen.getByRole('button', { name: 'Actualizar plan' }).focus()
    await usuario.keyboard('{Enter}')

    expect(within(tabla()).getByText('192.168.10.128/27')).toBeInTheDocument()
    expect(document.activeElement).not.toBe(document.body)
    expect(resultados).toContainElement(document.activeElement as HTMLElement)
  })

  it('en el celular lleva la vista al resultado, que queda debajo del formulario', async () => {
    simularPantalla({ celular: true })
    const usuario = abrir()

    await usuario.click(calcular())

    expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce()
  })
})

describe('el formulario', () => {
  it('dice que es un ejemplo solo mientras lo es', async () => {
    const usuario = abrir()
    expect(screen.getByText(/Viene con un ejemplo/)).toBeInTheDocument()

    await usuario.click(calcular())
    expect(screen.queryByText(/Viene con un ejemplo/)).not.toBeInTheDocument()
  })

  it('no lo dice si el ejercicio llegó en un link', () => {
    abrir('#red=10.0.0.0/24&s=50:Aula')

    expect(screen.queryByText(/Viene con un ejemplo/)).not.toBeInTheDocument()
  })

  const filas = () => screen.getAllByLabelText(/^Nombre de la subred/)

  it('agrega una subred y deja el cursor listo para escribirla', async () => {
    const usuario = abrir()

    await usuario.click(screen.getByRole('button', { name: 'Agregar subred' }))

    expect(filas()).toHaveLength(5)
    expect(filas()[4]).toHaveFocus()
  })

  it('quita la subred elegida, pero nunca la última', async () => {
    const usuario = abrir()

    await usuario.click(screen.getByRole('button', { name: 'Quitar TI' }))
    expect(screen.queryByDisplayValue('TI')).not.toBeInTheDocument()

    while (filas().length > 1) await usuario.click(screen.getAllByRole('button', { name: /^Quitar/ }).at(-1)!)
    expect(screen.getByRole('button', { name: /^Quitar/ })).toBeDisabled()
  })
})

describe('el mapa y la tabla', () => {
  it('señalar un bloque resalta su fila y muestra su detalle', async () => {
    const usuario = abrir()
    const bloque = screen.getByRole('listitem', { name: /^Ventas/ })
    const fila = within(tabla()).getByRole('row', { name: /Ventas/ })

    await usuario.hover(bloque)
    expect(fila).toHaveAttribute('data-resaltada', 'true')
    expect(screen.getByText('Ventas: 192.168.10.128/26, 62 hosts útiles')).toBeInTheDocument()

    await usuario.unhover(bloque)
    expect(fila).toHaveAttribute('data-resaltada', 'false')

    await usuario.hover(screen.getByRole('listitem', { name: /Libre: 192\.168\.10\.240/ }))
    expect(screen.getByText('Libre: 192.168.10.240/28')).toBeInTheDocument()
  })

  it('funciona con el teclado y también desde la tabla', async () => {
    const usuario = abrir()
    const bloque = screen.getByRole('listitem', { name: /^TI/ })
    const fila = within(tabla()).getByRole('row', { name: /TI/ })

    act(() => bloque.focus())
    expect(fila).toHaveAttribute('data-resaltada', 'true')
    act(() => bloque.blur())
    expect(fila).toHaveAttribute('data-resaltada', 'false')

    await usuario.hover(fila)
    expect(bloque).toHaveAttribute('data-resaltado', 'true')
    await usuario.unhover(fila)
    expect(bloque).toHaveAttribute('data-resaltado', 'false')
  })
})

describe('la cuenta paso a paso', () => {
  it('abre la primera subred y deja las demás a un toque', async () => {
    const usuario = abrir()
    expect(screen.getByText('100 hosts + red + broadcast = 102')).toBeVisible()
    expect(screen.getByText('50 hosts + red + broadcast = 52')).not.toBeVisible()

    await usuario.click(screen.getByText('192.168.10.128/26', { selector: 'summary *' }))

    expect(screen.getByText('50 hosts + red + broadcast = 52')).toBeVisible()
    expect(screen.getByText('52 entran en un bloque de 64, que es 2⁶')).toBeVisible()
  })
})

describe('el link', () => {
  it('abre el ejercicio compartido con sus opciones', () => {
    abrir('#red=10.0.0.0/24&s=50:Aula%201&v=15:Aula%201&router=g0/0')

    expect(screen.getByLabelText('Red')).toHaveValue('10.0.0.0/24')
    expect(within(tabla()).getByText('Aula 1')).toBeInTheDocument()
    expect(screen.getByLabelText('VLAN de Aula 1')).toHaveValue('15')
    expect(screen.getByLabelText('Configuración del router')).toHaveTextContent('interface GigabitEthernet0/0.15')
  })

  it('si está dañado lo dice y muestra el ejemplo', () => {
    abrir('#red=10.0.0.0/24&s=5')

    expect(screen.getByRole('alert')).toHaveTextContent('incompleto o dañado')
    expect(within(tabla()).getByText('TI')).toBeInTheDocument()
  })

  it('pegar otro link en la misma pestaña carga ese ejercicio', async () => {
    abrir('#red=10.0.0.0/24&s=50:Aula')

    act(() => {
      window.history.replaceState(null, '', '#red=172.16.0.0/16&s=9:Lab')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })

    expect(screen.getByLabelText('Red')).toHaveValue('172.16.0.0/16')
    expect(within(tabla()).getByText('Lab')).toBeInTheDocument()
  })

  it('cuando otro ejercicio llega por la dirección, el estado lo anuncia aunque el plan se parezca', () => {
    abrir('#red=10.0.0.0/24&s=50:Aula')

    act(() => {
      window.history.replaceState(null, '', '#red=10.0.0.0/24&s=50:Otra')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })

    expect(screen.getByRole('status')).toHaveTextContent('Se abrió otro ejercicio desde la dirección de la página.')
  })

  it('la dirección de la página sigue al ejercicio, y con el ejemplo queda limpia', async () => {
    const usuario = abrir()
    expect(window.location.hash).toBe('')

    await reemplazar(usuario, 'Red', '10.0.0.0/24')
    await usuario.click(calcular())

    expect(window.location.hash).toBe('#red=10.0.0.0/24&s=100:TI&s=50:Ventas&s=20:Gerencia&s=2:Enlace-R1-R2')
  })
})

describe('IPv6', () => {
  it('se elige arriba, va en la dirección y se vuelve a IPv4 sin perder nada', async () => {
    const usuario = abrir()

    await usuario.click(screen.getByRole('button', { name: 'IPv6' }))
    expect(screen.getByRole('heading', { name: 'Subredes IPv6' })).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Subredes asignadas' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'IPv6' })).toHaveAttribute('aria-pressed', 'true')
    expect(window.location.hash).toBe('#herramienta=ipv6&p6=2001:db8:acad::/48&n6=64&c6=8')

    await usuario.click(screen.getByRole('button', { name: 'IPv4 (VLSM)' }))
    expect(within(tabla()).getByText('192.168.10.0/25')).toBeInTheDocument()
    expect(window.location.hash).toBe('')
  })

  it('si llega un link de IPv6 mientras se trabaja en IPv4, la vista IPv6 deja volver al anterior', async () => {
    const usuario = abrir('#red=10.0.0.0/24&s=50:Aula')

    act(() => {
      window.history.replaceState(null, '', '#herramienta=ipv6&p6=2001:db8::/32&n6=48')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(screen.getByRole('heading', { name: 'Subredes IPv6' })).toBeInTheDocument()
    expect(screen.getAllByText('Se abrió otro ejercicio desde la dirección de la página.')).not.toHaveLength(0)

    await usuario.click(screen.getByRole('button', { name: 'Volver al anterior' }))
    expect(within(tabla()).getByText('Aula')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Volver al anterior' })).not.toBeInTheDocument()
  })

  it('un link de IPv6 abre la sección IPv6 con lo que trae', () => {
    abrir('#herramienta=ipv6&p6=2001:db8::/32&n6=48&c6=2')

    const subredes = screen.getByRole('table', { name: 'Subredes IPv6' })
    expect(within(subredes).getByText('2001:db8::/48')).toBeInTheDocument()
    expect(within(subredes).getByText('2001:db8:1::/48')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Compartir' })).toBeInTheDocument()
  })
})

describe('los idiomas', () => {
  it('usa el del navegador y se puede cambiar sin perder lo escrito', async () => {
    simularIdiomas('en-US')
    const usuario = abrir()
    expect(screen.getByRole('button', { name: 'Calculate plan' })).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('lang', 'en')

    await reemplazar(usuario, 'Network', '10.0.0.0/24')
    await usuario.click(screen.getByRole('button', { name: 'ES Español' }))

    expect(calcular()).toBeInTheDocument()
    expect(screen.getByLabelText('Red')).toHaveValue('10.0.0.0/24')
    expect(document.documentElement).toHaveAttribute('lang', 'es')
    expect(document.title).toContain('paso a paso')
    expect(localStorage.getItem('netplanner.idioma')).toBe('es')
  })

  it('traduce el ejemplo mientras nadie lo toque, y nunca lo que escribió la persona', async () => {
    simularIdiomas('en-US')
    const usuario = abrir()
    expect(screen.getByLabelText('Name of subnet 2')).toHaveValue('Sales')

    await usuario.click(screen.getByRole('button', { name: 'ES Español' }))
    expect(screen.getByLabelText('Nombre de la subred 2')).toHaveValue('Ventas')
    expect(within(tabla()).getByText('Ventas')).toBeInTheDocument()

    await reemplazar(usuario, 'Nombre de la subred 2', 'Compras')
    await usuario.click(screen.getByRole('button', { name: 'EN English' }))
    expect(screen.getByLabelText('Name of subnet 2')).toHaveValue('Compras')
  })

  it('traduce también los errores que ya estaban en pantalla', async () => {
    const usuario = abrir('#red=10.0.0.0/30&s=50:Aula')
    expect(screen.getByRole('alert')).toHaveTextContent('No alcanza')

    await usuario.click(screen.getByRole('button', { name: 'EN English' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Not enough room')
  })
})

describe('el uso fuera de lo común', () => {
  it('sigue en pie si el navegador se niega a cambiar la dirección, como hace Safari tras muchos cambios', async () => {
    const usuario = abrir()
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {
      throw new DOMException('Demasiados cambios', 'SecurityError')
    })

    await usuario.type(screen.getByLabelText('DNS (opcional)'), '8.8.8.8')

    expect(screen.getByLabelText('Configuración del router')).toHaveTextContent('dns-server 8.8.8.8')
  })

  it('no usa la red: ningún cálculo sale del navegador', async () => {
    const pedir = vi.spyOn(globalThis, 'fetch')
    const usuario = abrir()

    await usuario.click(calcular())

    expect(pedir).not.toHaveBeenCalled()
  })
})
