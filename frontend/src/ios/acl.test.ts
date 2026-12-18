import { describe, expect, it } from 'vitest'
import { intentar } from '../dominio/errores.ts'
import { planificarVlsm } from '../dominio/vlsm.ts'
import {
  configurarAcl,
  generarAcl,
  OPCIONES_ACL_INICIALES,
  type ConfigAcl,
  type OpcionesAcl,
  type ReglaAcl,
  type ReglaEditable,
} from './acl.ts'
import { descripcionIos } from './nombres.ts'

const regla = (cambios: Partial<ReglaAcl> = {}): ReglaAcl => ({
  accion: 'permit',
  protocolo: 'ip',
  origen: 'any',
  destino: 'any',
  puerto: null,
  puertoHasta: null,
  comentario: null,
  ...cambios,
})

const base: ConfigAcl = {
  tipo: 'extendida',
  nombre: 'WEB',
  reglas: [
    regla({ protocolo: 'tcp', origen: '192.168.10.0/24', destino: '10.0.0.5', puerto: 80, comentario: 'Ventas al servidor web' }),
    regla({ protocolo: 'udp', puerto: 20, puertoHasta: 21 }),
    regla({ accion: 'deny' }),
  ],
  aplicar: { interfaz: 'g0/0/0', direccion: 'in' },
}

const acl = (cambios: Partial<ConfigAcl> = {}) => generarAcl({ ...base, ...cambios }, 'Generado por NetPlanner')
const estandar = (reglas: ReglaAcl[], cambios: Partial<ConfigAcl> = {}) =>
  acl({ tipo: 'estandar', nombre: 'STD', reglas, aplicar: null, ...cambios })
const soloOrigen = (accion: 'permit' | 'deny', origen: string) =>
  regla({ accion, origen, protocolo: null, destino: null })
const falla = (cambios: Partial<ConfigAcl>) => intentar(() => acl(cambios)).fallo
const fallaRegla = (cambios: Partial<ReglaAcl>) => falla({ reglas: [regla(cambios)] })

describe('generarAcl', () => {
  it('arma la lista extendida y la aplica, igual que la API', () => {
    expect(acl().texto).toBe(
      [
        '! Generado por NetPlanner',
        'enable',
        'configure terminal',
        'ip access-list extended WEB',
        ' remark Ventas al servidor web',
        ' permit tcp 192.168.10.0 0.0.0.255 host 10.0.0.5 eq 80',
        ' permit udp any any range 20 21',
        ' deny ip any any',
        'exit',
        'interface GigabitEthernet0/0/0',
        ' ip access-group WEB in',
        'exit',
        'end',
        '',
      ].join('\n'),
    )
  })

  it.each([
    ['10.0.0.5', 'host 10.0.0.5'],
    ['10.0.0.5/32', 'host 10.0.0.5'],
    [' 192.168.10.0/24 ', '192.168.10.0 0.0.0.255'],
    ['192.168.10.0/255.255.255.0', '192.168.10.0 0.0.0.255'],
    ['ANY', 'any'],
    ['0.0.0.0/0', 'any'],
  ])('host y any se escriben como en IOS: %j', (origen, ios) => {
    expect(estandar([soloOrigen('permit', origen)]).texto).toContain(`\n permit ${ios}\n`)
  })

  it('una estándar numerada solo filtra por origen y avisa dónde aplicarla', () => {
    const bloque = estandar([soloOrigen('deny', '192.168.10.5/32'), soloOrigen('permit', 'any')], {
      nombre: '10',
      aplicar: { interfaz: 'g0/0/1', direccion: 'out' },
    })

    expect(bloque.texto).toContain('ip access-list standard 10\n deny host 192.168.10.5\n permit any\nexit\n')
    expect(bloque.consejos).toEqual([{ codigo: 'acl-ubicacion', tipo: 'estandar' }])
  })

  it('se aplica en una subinterfaz', () => {
    expect(acl({ aplicar: { interfaz: 'g0/0/0.20', direccion: 'out' } }).texto).toContain(
      'interface GigabitEthernet0/0/0.20\n ip access-group WEB out\nexit\n',
    )
  })

  it('avisa una regla tapada por otra anterior', () => {
    const { consejos } = acl({
      reglas: [
        regla({ origen: '10.0.0.0/8' }),
        regla({ accion: 'deny', protocolo: 'tcp', origen: '10.1.0.0/16', destino: '8.8.8.8', puerto: 53 }),
        regla({ protocolo: 'tcp', origen: '192.168.0.0/16', puerto: 443 }),
      ],
      aplicar: null,
    })

    expect(consejos).toEqual([{ codigo: 'acl-regla-tapada', regla: 2, por: 1 }])
  })

  it('un rango de puertos tapa a los que caben adentro, no a los que se salen', () => {
    const tapadas = (puerto: number, puertoHasta: number | null) =>
      acl({
        reglas: [regla({ protocolo: 'tcp', puerto: 20, puertoHasta: 30 }), regla({ protocolo: 'tcp', puerto, puertoHasta })],
        aplicar: null,
      }).consejos

    expect(tapadas(25, 30)).toEqual([{ codigo: 'acl-regla-tapada', regla: 2, por: 1 }])
    expect(tapadas(25, 31)).toEqual([])
  })

  it('una lista solo con deny avisa que bloquea todo', () => {
    expect(acl({ reglas: [regla({ accion: 'deny' })], aplicar: null }).consejos).toEqual([{ codigo: 'acl-solo-deny' }])
  })

  it.each([
    ['estandar', '1', true],
    ['estandar', '99', true],
    ['estandar', '1300', true],
    ['estandar', '1999', true],
    ['estandar', '100', false],
    ['estandar', '2000', false],
    ['extendida', '100', true],
    ['extendida', '199', true],
    ['extendida', '2000', true],
    ['extendida', '2699', true],
    ['extendida', '99', false],
    ['extendida', '2700', false],
  ] as const)('un número fuera del rango del tipo da error: %s %s', (tipo, nombre, vale) => {
    const reglas = tipo === 'estandar' ? [soloOrigen('permit', 'any')] : [regla()]
    const fallo = intentar(() => acl({ tipo, nombre, reglas, aplicar: null })).fallo

    expect(fallo).toEqual(vale ? null : { codigo: 'acl-numero-fuera-de-rango', tipo })
  })

  it.each(['', 'con espacio', 'Ñandú', '-WEB', 'x'.repeat(33)])('rechaza el nombre %j', (nombre) => {
    expect(falla({ nombre })).toEqual({ codigo: 'acl-nombre-invalido', texto: nombre })
  })

  it('rechaza una lista vacía', () => {
    expect(falla({ reglas: [] })).toEqual({ codigo: 'acl-sin-reglas' })
  })

  it.each([
    [{ origen: '10.0.0' }, { codigo: 'acl-direccion-invalida', regla: 1, texto: '10.0.0' }],
    [{ destino: '10.0.0.0/33' }, { codigo: 'acl-direccion-invalida', regla: 1, texto: '10.0.0.0/33' }],
    [{ origen: '10.0.0.5/24' }, { codigo: 'acl-bits-de-host', regla: 1, texto: '10.0.0.5/24', red: '10.0.0.0/24' }],
    [{ destino: null }, { codigo: 'acl-sin-destino', regla: 1 }],
    [{ protocolo: 'icmp', puerto: 80 }, { codigo: 'acl-puerto-sin-tcp-udp', regla: 1 }],
    [{ protocolo: 'tcp', puertoHasta: 80 }, { codigo: 'acl-hasta-sin-puerto', regla: 1 }],
    [{ protocolo: 'tcp', puerto: 80, puertoHasta: 70 }, { codigo: 'acl-puertos-invertidos', regla: 1, desde: 80, hasta: 70 }],
    [{ protocolo: 'tcp', puerto: 0 }, { codigo: 'acl-puerto-invalido', regla: 1 }],
    [{ protocolo: 'tcp', puerto: 65536 }, { codigo: 'acl-puerto-invalido', regla: 1 }],
  ] as const)('rechaza la regla incoherente %j', (cambios, fallo) => {
    expect(fallaRegla(cambios)).toEqual(fallo)
  })

  it('una estándar no filtra por destino, protocolo ni puerto', () => {
    expect(intentar(() => estandar([regla()])).fallo).toEqual({ codigo: 'acl-estandar-solo-origen', regla: 1 })
  })

  it('rechaza la interfaz donde se aplica si no es de Cisco', () => {
    expect(falla({ aplicar: { interfaz: 'x0/1', direccion: 'in' } })).toEqual({ codigo: 'acl-interfaz-invalida', texto: 'x0/1' })
  })

  it('los comentarios con tildes salen como texto seguro', () => {
    const comentario = descripcionIos('Ventas → Ñandú 🚀\nreload')

    expect(comentario).toBe('Ventas Nandu reload')
    expect(acl({ reglas: [regla({ comentario })] }).texto).toContain('\n remark Ventas Nandu reload\n permit ip any any\n')
    expect(fallaRegla({ comentario: 'Ñandú\nreload' })).toEqual({ codigo: 'acl-comentario-invalido', regla: 1 })
  })
})

describe('configurarAcl, desde la pestaña', () => {
  const plan = planificarVlsm('192.168.10.0/24', [
    { nombre: 'Ventas 🚀 Ñandú', hosts: 100 },
    { nombre: 'TI', hosts: 50 },
  ]).subredes
  const regla = (cambios: Partial<ReglaEditable> = {}): ReglaEditable => ({
    accion: 'permit',
    protocolo: 'ip',
    origen: { tipo: 'subred', nombre: 'Ventas 🚀 Ñandú' },
    destino: { tipo: 'cualquiera' },
    puerto: '',
    ...cambios,
  })
  const armar = (cambios: Partial<OpcionesAcl>) =>
    intentar(() => configurarAcl(plan, { ...OPCIONES_ACL_INICIALES, ...cambios }, 'c'))

  it('arranca vacía y pide una regla', () => {
    expect(OPCIONES_ACL_INICIALES.reglas).toEqual([])
    expect(armar({}).fallo).toEqual({ codigo: 'acl-sin-reglas' })
  })

  it('usa la red de cada subred del plan, any o lo que se escribió', () => {
    const { valor } = armar({
      reglas: [
        regla({ accion: 'deny', protocolo: 'tcp', destino: { tipo: 'subred', nombre: 'TI' }, puerto: ' 80 ' }),
        regla({ origen: { tipo: 'escrita', texto: '10.0.0.5' } }),
      ],
    })

    expect(valor?.texto).toContain(
      'ip access-list extended ACL1\n deny tcp 192.168.10.0 0.0.0.127 192.168.10.128 0.0.0.63 eq 80\n permit ip host 10.0.0.5 any\nexit\n',
    )
  })

  it('en una estándar ignora protocolo, destino y puerto', () => {
    const { valor } = armar({ tipo: 'estandar', nombre: '10', reglas: [regla({ protocolo: 'tcp', puerto: '80' })] })

    expect(valor?.texto).toContain('ip access-list standard 10\n permit 192.168.10.0 0.0.0.127\nexit\n')
  })

  it('el puerto solo cuenta con tcp o udp', () => {
    expect(armar({ reglas: [regla({ protocolo: 'icmp', puerto: '80' })] }).valor?.texto).toContain(
      ' permit icmp 192.168.10.0 0.0.0.127 any\n',
    )
    expect(armar({ reglas: [regla({ protocolo: 'tcp', puerto: 'web' })] }).fallo).toEqual({
      codigo: 'acl-puerto-invalido',
      regla: 1,
    })
  })

  it('se aplica solo si se escribió la interfaz', () => {
    expect(armar({ reglas: [regla()] }).valor?.texto).not.toContain('access-group')
    expect(armar({ reglas: [regla()], interfaz: 'g0/0/0.10', direccion: 'out' }).valor?.texto).toContain(
      'interface GigabitEthernet0/0/0.10\n ip access-group ACL1 out\nexit\n',
    )
  })

  it('sigue a cada subred por su nombre aunque el plan cambie de orden', () => {
    const otroPlan = planificarVlsm('192.168.10.0/24', [
      { nombre: 'TI', hosts: 100 },
      { nombre: 'Ventas 🚀 Ñandú', hosts: 50 },
    ]).subredes
    const reglas = [regla({ destino: { tipo: 'subred', nombre: 'TI' } })]

    expect(configurarAcl(otroPlan, { ...OPCIONES_ACL_INICIALES, reglas }, 'c').texto).toContain(
      ' permit ip 192.168.10.128 0.0.0.63 192.168.10.0 0.0.0.127\n',
    )
  })

  it('si la subred elegida ya no está en el plan, falla en vez de dejar pasar todo', () => {
    expect(armar({ reglas: [regla({ origen: { tipo: 'subred', nombre: 'Bodega' } })] }).fallo).toEqual({
      codigo: 'acl-direccion-invalida',
      regla: 1,
      texto: '',
    })
  })

  it('los nombres de las subredes con tildes o emojis no llegan al texto', () => {
    const texto = armar({ reglas: [regla(), regla({ origen: { tipo: 'subred', nombre: 'TI' } })] }).valor?.texto ?? ''

    expect(texto).toMatch(/^[\x20-\x7e\n]*$/)
    expect(texto).not.toMatch(/Ventas|TI\b/)
  })
})
