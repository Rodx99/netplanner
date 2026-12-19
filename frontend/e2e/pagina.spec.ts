import { expect, test, type Locator, type Page } from '@playwright/test'

const tabla = (pagina: Page) => pagina.getByRole('table', { name: 'Subredes asignadas' })
const portapapeles = (pagina: Page) => pagina.evaluate(() => navigator.clipboard.readText())

async function escribirEjercicio(pagina: Page) {
  await pagina.getByLabel('Red', { exact: true }).fill('172.16.0.0 255.255.252.0')
  await pagina.getByLabel('Nombre de la subred 1').fill('Sala de computación')
  await pagina.getByLabel('Hosts de la subred 1').fill('200')
  await pagina.getByRole('button', { name: 'Calcular plan' }).click()
}

test('resuelve un ejercicio de principio a fin y copia la configuración', async ({ page }) => {
  await page.goto('/')
  await escribirEjercicio(page)

  await expect(tabla(page).getByRole('row', { name: /Sala de computación/ })).toContainText('172.16.0.0/24')
  await expect(tabla(page)).toBeInViewport()
  await expect(page.getByText('200 hosts + red + broadcast = 202')).toBeVisible()

  await page.getByLabel('VLAN de Sala de computación').fill('15')
  await page.getByRole('button', { name: 'Copiar' }).click()
  await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible()
  const router = await portapapeles(page)
  expect(router).toContain('interface GigabitEthernet0/0/0.15\n description Sala de computacion\n encapsulation dot1Q 15\n')
  expect(router).toContain('ip dhcp pool Sala-de-computacion\n')

  await page.getByRole('tab', { name: 'Switch' }).click()
  await expect(page.getByLabel('Configuración del switch')).toContainText('vlan 15')
  await page.getByRole('button', { name: 'Copiar' }).click()
  await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible()
  const deSwitch = await portapapeles(page)
  expect(deSwitch).toContain('vlan 15\n name Sala-de-computacion\nexit\n')
  expect(deSwitch).not.toContain('encapsulation')
})

test('el link compartido abre el mismo ejercicio en otro navegador', async ({ page, browser }) => {
  await page.goto('/')
  await escribirEjercicio(page)
  await page.getByLabel('DNS (opcional)').fill('8.8.8.8')
  await page.getByRole('button', { name: 'Compartir este ejercicio' }).click()
  await expect(page.getByText('Link copiado')).toBeVisible()
  const link = await portapapeles(page)
  expect(link).toBe(page.url())

  const otro = await browser.newContext({ locale: 'en-US' })
  const invitado = await otro.newPage()
  await invitado.goto(link)

  await expect(invitado.getByRole('table', { name: 'Assigned subnets' })).toContainText('Sala de computación')
  await expect(invitado.getByLabel('DNS (optional)')).toHaveValue('8.8.8.8')
  await otro.close()
})

test('sigue funcionando sin conexión y no pide nada fuera de la página', async ({ page, context, baseURL }) => {
  const problemas: string[] = []
  const pedidos: string[] = []
  page.on('console', (m) => m.type() === 'error' && problemas.push(m.text()))
  page.on('pageerror', (e) => problemas.push(String(e)))
  page.on('request', (r) => pedidos.push(r.url()))

  await page.goto('/', { waitUntil: 'networkidle' })
  expect(pedidos.every((url) => url.startsWith(`${baseURL}/`))).toBe(true)

  const alAbrir = pedidos.length
  await context.setOffline(true)
  await escribirEjercicio(page)
  await page.getByRole('button', { name: 'EN English' }).click()

  await expect(page.getByRole('table', { name: 'Assigned subnets' })).toContainText('172.16.0.0/24')
  expect(pedidos).toHaveLength(alAbrir)
  expect(problemas).toEqual([])
})

test('la propia página bloquea cualquier intento de mandar datos afuera', async ({ page }) => {
  await page.goto('/')

  const resultado = await page.evaluate(() => fetch('/favicon.svg').then(() => 'salió', () => 'bloqueado'))

  expect(resultado).toBe('bloqueado')
})

/** Aprieta Tab hasta llegar al destino, como alguien sin mouse. Falla si no llega en `maximo` pasos. */
async function tabularHasta(pagina: Page, destino: Locator, maximo = 60) {
  for (let paso = 0; paso < maximo; paso++) {
    await pagina.keyboard.press('Tab')
    if (await destino.evaluate((el) => el === document.activeElement)) return
  }
  throw new Error(`Con ${maximo} veces Tab no se llegó a ${destino}`)
}

test('se puede usar solo con el teclado', async ({ page }) => {
  await page.goto('/')

  await tabularHasta(page, page.getByLabel('Red', { exact: true }))
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('10.0.0.0/24')
  await page.keyboard.press('Enter')
  await expect(tabla(page)).toContainText('10.0.0.0/25')

  await tabularHasta(page, page.getByRole('button', { name: 'Agregar subred' }))
  await page.keyboard.press('Enter')
  await page.keyboard.type('Bodega')
  await page.keyboard.press('Tab')
  await page.keyboard.type('5')
  await page.keyboard.press('Enter')
  await expect(tabla(page)).toContainText('Bodega')

  await tabularHasta(page, page.locator('summary', { hasText: 'Bodega' }))
  await page.keyboard.press('Enter')
  await expect(page.getByText('5 hosts + red + broadcast = 7')).toBeVisible()

  await tabularHasta(page, page.getByRole('tab', { name: 'Router' }))
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Switch' })).toBeFocused()
  await expect(page.getByLabel('Configuración del switch')).toContainText('name Bodega')
})

test('en la pantalla más chica nada se sale de los costados', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const largo = 'Departamento de Administracion, Finanzas y Recursos Humanos'
  await page.goto(`/#red=10.0.0.0/8&s=2000000:${largo}&s=70000:${'W'.repeat(60)}&s=62:Aula&s=2:R1-R2`)
  await expect(tabla(page)).toContainText(largo)

  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

  expect(sobra).toBe(0)
})


/** '#red=…&s=2:E1&s=2:E2…': tantas subredes de 2 hosts como se pidan. */
function linkConEnlaces(red: string, cantidad: number) {
  const subredes = Array.from({ length: cantidad }, (_, i) => `s=2:E${i + 1}`)
  return `/#red=${red}&${subredes.join('&')}`
}

const sobraDelDocumento = (pagina: Page) =>
  pagina.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test('con 60 subredes el mapa entra en la pantalla más chica', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(linkConEnlaces('10.0.0.0/24', 60))
  await expect(tabla(page)).toContainText('E60')

  const mapa = page.locator('.mapa')
  const sobraDelMapa = await mapa.evaluate((el) => el.scrollWidth - el.clientWidth)

  expect(await sobraDelDocumento(page)).toBe(0)
  expect(sobraDelMapa).toBe(0)
})

test('con 256 subredes nada se sale de los costados', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(linkConEnlaces('10.0.0.0/22', 256))
  await expect(tabla(page)).toContainText('E256')

  expect(await sobraDelDocumento(page)).toBe(0)
})

test('si otra página cambia el ejercicio, avisa y deja volver', async ({ page }) => {
  await page.goto('/#red=10.0.0.0/24&s=50:Aula')
  await expect(tabla(page)).toContainText('Aula')

  await page.evaluate(() => {
    window.location.hash = '#red=10.0.0.0/24&s=5:Otra'
  })
  await expect(tabla(page)).toContainText('Otra')
  // exact: el mismo texto también va, oculto, en la línea que se anuncia al lector de pantalla.
  await expect(page.getByText('Se abrió otro ejercicio desde la dirección de la página.', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Volver al anterior' }).click()
  await expect(tabla(page)).toContainText('Aula')
  await expect(page.getByText('Se abrió otro ejercicio')).toHaveCount(0)
  await expect(page).toHaveURL(/#red=10\.0\.0\.0\/24&s=50:Aula$/)
  // El botón desaparece al volver: el teclado sigue en los resultados y no salta al principio.
  expect(await page.evaluate(() => document.activeElement?.closest('.resultados') !== null)).toBe(true)
})

test('se practica en el celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#red=192.168.10.0/24&s=50:Ventas&modo=practica')
  await expect(page.getByRole('table', { name: 'Subredes asignadas' })).toHaveCount(0)

  const respuestas: [string, string][] = [
    ['Red con prefijo', '192.168.10.0/26'],
    ['Primer host', '192.168.10.1'],
    ['Último host', '192.168.10.62'],
    ['Broadcast', '192.168.10.63'],
  ]
  for (const [campo, valor] of respuestas) await page.getByLabel(`${campo} de Ventas`).fill(valor)
  await page.getByRole('button', { name: 'Comprobar' }).click()

  await expect(page.locator('.nota.bien')).toHaveCount(4)
  await expect(page.getByText('4 de 4 bien')).toBeVisible()
  expect(await sobraDelDocumento(page)).toBeLessThanOrEqual(0)
})

test('se copia OSPF y se arma una ACL en el celular sin que nada se salga', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/#red=192.168.10.0/24&s=100:Laboratorio de redes&s=50:Ventas&s=2:R1-R2')

  await page.getByRole('tab', { name: 'OSPF' }).click()
  await page.getByRole('button', { name: 'Copiar' }).click()
  await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible()
  const ospf = await portapapeles(page)
  expect(ospf).toContain('router ospf 1\n router-id 1.1.1.1\n network 192.168.10.0 0.0.0.127 area 0\n')
  expect(ospf).toContain(' network 192.168.10.192 0.0.0.3 area 0\n passive-interface GigabitEthernet0/0/0.10\n')
  expect(await sobraDelDocumento(page)).toBeLessThanOrEqual(0)

  await page.getByRole('tab', { name: 'ACL' }).click()
  await page.getByRole('button', { name: 'Agregar regla' }).click()
  await page.getByLabel('Protocolo de la regla 1').selectOption('tcp')
  await page.getByLabel('Destino de la regla 1').selectOption({ label: 'Escribir…' })
  await page.getByLabel('Dirección de destino de la regla 1').fill('10.0.0.5')
  await page.getByLabel('Puerto de la regla 1').fill('443')
  await page.getByLabel('Aplicar en la interfaz (opcional)').fill('g0/0/0.10')

  await expect(page.getByLabel('Configuración de la ACL')).toContainText(
    'permit tcp 192.168.10.0 0.0.0.127 host 10.0.0.5 eq 443',
  )
  expect(await sobraDelDocumento(page)).toBeLessThanOrEqual(0)
})

test('IPv6 en el celular: viaja en el link y nada se sale de los costados', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await page.getByRole('button', { name: 'IPv6' }).click()

  await page.getByLabel('Prefijo', { exact: true }).fill('2001:db8:acad::/48')
  await page.getByLabel('Nuevo prefijo').fill('64')
  await page.getByLabel('Cuántas mostrar (opcional)').fill('')
  const subredes = page.getByRole('table', { name: 'Subredes IPv6' })
  await expect(subredes.getByRole('row')).toHaveCount(1025)
  await expect(page.getByText('Se muestran las primeras 1.024 de 65.536.')).toBeVisible()
  expect(await sobraDelDocumento(page)).toBeLessThanOrEqual(0)

  await page.getByLabel('Prefijo', { exact: true }).fill('::/0')
  await page.getByLabel('Nuevo prefijo').fill('128')
  await expect(page.getByText('340.282.366.920.938.463.463.374.607.431.768.211.456 (2¹²⁸)')).toBeVisible()
  expect(await sobraDelDocumento(page)).toBeLessThanOrEqual(0)

  await page.getByLabel('Cuántas mostrar (opcional)').fill('3')
  await page.reload()
  await expect(page.getByRole('button', { name: 'IPv6' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('table', { name: 'Subredes IPv6' }).getByRole('row')).toHaveCount(4)
})
