import type { Fallo } from '../dominio/errores.ts'
import type { Consejo } from '../ios/configuracion.ts'
import type { Textos } from './es.ts'
import { superindice } from './formato.ts'
import { LIMITE_SUBREDES } from '../dominio/ipv6.ts'

const numero = (n: number) => n.toLocaleString('en-US')

// The checkbox and the tips that name it use the same text.
const CASILLA_DOT1Q = 'My switch is a 3560 (or supports ISL)'
const CASILLA_PASIVAS = 'Passive LAN interfaces'

export const en: Textos = {
  numero,
  documento: 'NetPlanner · Step-by-step VLSM and Cisco configuration',
  ejemplo: {
    red: '192.168.10.0/24',
    subredes: [
      { nombre: 'IT', hosts: '100' },
      { nombre: 'Sales', hosts: '50' },
      { nombre: 'Management', hosts: '20' },
      { nombre: 'Link-R1-R2', hosts: '2' },
    ],
  },
  cabecera: {
    subtitulo: 'VLSM plan',
    subtituloIpv6: 'IPv6 subnets',
    descripcionIpv6: 'Type an IPv6 prefix and see which subnets it splits into and how many there are.',
    descripcion: 'Type your exercise to see the subnets, the step-by-step math and the configuration for Packet Tracer.',
    idioma: 'Language',
  },
  formulario: {
    titulo: 'Network and subnets',
    ayuda: 'It starts with an example. Replace it with your exercise.',
    red: 'Network',
    subredes: 'Subnets you need',
    nombre: 'Name',
    hosts: 'Hosts',
    nombreDe: (n) => `Name of subnet ${n}`,
    hostsDe: (n) => `Hosts of subnet ${n}`,
    quitar: 'Remove',
    quitarA: (nombre, n) => `Remove ${nombre || `subnet ${n}`}`,
    agregar: 'Add subnet',
    calcular: 'Calculate plan',
  },
  resultados: {
    listo: (subredes, uso) =>
      `Plan calculated: ${subredes} ${subredes === 1 ? 'subnet' : 'subnets'}, ${numero(uso)}% of the network in use.`,
    viejo: 'You changed the exercise and this plan is for the previous one.',
    actualizar: 'Update plan',
    linkDanado: 'The link is incomplete or damaged, so here is an example instead.',
    otroEjercicio: 'Another exercise was opened from the page address.',
    volverAlAnterior: 'Go back to the previous one',
  },
  resumen: {
    titulo: 'Summary',
    red: 'Network',
    enUso: 'Addresses in use',
    de: (usadas, total) => `${numero(usadas)} of ${numero(total)}`,
    porcentaje: (n) => `${numero(n)}%`,
    libres: 'Free to grow',
    sobrantes: 'Spare hosts',
    porRedondeo: 'from rounding up to powers of 2',
    bloques: 'Free blocks',
  },
  mapa: {
    titulo: 'Address map',
    ayuda: 'Each block is as wide as its share of the network.',
    senalar: 'Tap or point at a block to see its details.',
    libre: 'free',
    bloqueLibre: (cidr) => `Free: ${cidr}`,
    subred: (s) => `${s.nombre}: ${s.red}/${s.prefijo}, ${numero(s.hosts_utiles)} usable hosts`,
  },
  tabla: {
    titulo: 'Assigned subnets',
    nombre: 'Name',
    pedidos: 'Needed',
    utiles: 'Usable',
    red: 'Network',
    mascara: 'Mask',
    rango: 'Usable range',
    hasta: 'to ',
    broadcast: 'Broadcast',
  },
  pasos: {
    titulo: 'How it is calculated',
    orden:
      'Go from the largest subnet to the smallest, because every block has to start at a multiple of its own size: a block of 64 can only start at .0, .64, .128 or .192. In that order they fit together with no gaps.',
    etiquetas: {
      necesarias: 'Addresses',
      bloque: 'Block',
      prefijo: 'Prefix',
      comienzo: 'Starts at',
      resultado: 'Hosts',
    },
    necesarias: (e) => {
      const { hosts_solicitados: hosts } = e.subred
      return `${numero(hosts)} ${hosts === 1 ? 'host' : 'hosts'} + network + broadcast = ${numero(e.necesarias)}`
    },
    bloque: (e) => `${numero(e.necesarias)} fit in a block of ${numero(e.bloque)}, which is 2${superindice(e.bits)}`,
    prefijo: (e) => `32 − ${e.bits} = /${e.subred.prefijo}, mask ${e.subred.mascara}`,
    comienzo: (e) =>
      e.anterior
        ? `${e.subred.red}, right after the previous broadcast (${e.anterior})`
        : `${e.subred.red}, the start of the network`,
    resultado: (e) => `from ${e.subred.primer_host} to ${e.subred.ultimo_host}, with broadcast ${e.subred.broadcast}`,
  },
  configuracion: {
    titulo: 'Configuration for Packet Tracer',
    ayuda: 'Each subnet is a VLAN, and the router takes the first usable address of each one.',
    subred: 'Subnet',
    vlan: 'VLAN',
    vlanDe: (nombre) => `VLAN for ${nombre}`,
    gateway: 'Router IP',
    interfaces: { router: 'Router interface', troncal: 'Switch trunk port' },
    otraInterfaz: 'Another interface…',
    otras: { router: 'Another router interface', troncal: 'Another switch port' },
    dns: 'DNS (optional)',
    dot1q: CASILLA_DOT1Q,
    dnsDeMuestra: 'For example 8.8.8.8',
    equipo: 'Device',
    equipos: { router: 'Router', switch: 'Switch', ospf: 'OSPF', acl: 'ACL' },
    bloqueDe: {
      router: 'Router configuration',
      switch: 'Switch configuration',
      ospf: 'OSPF configuration',
      acl: 'ACL configuration',
    },
    comoPegar: {
      router:
        'Paste it in the CLI tab of the router. If it first asks “Would you like to enter the initial configuration dialog?”, answer no.',
      switch: 'Paste it in the CLI tab of the switch.',
      ospf: 'Paste it in the CLI tab of the router, after the configuration from the Router tab.',
      acl: 'Paste it in the CLI tab of the router. Without an interface, the list is created but filters nothing.',
    },
    ospf: {
      ayuda: 'It advertises every subnet of the plan, links included, in area 0.',
      routerId: 'Router ID',
      proceso: 'OSPF process',
      pasivas: CASILLA_PASIVAS,
      rutaPorDefecto: 'Advertise the default route',
    },
    acl: {
      ayuda: 'Rules are checked from top to bottom and the first match decides. There is an implicit deny at the end.',
      tipo: 'ACL type',
      tipos: { extendida: 'Extended', estandar: 'Standard' },
      nombre: 'Name or number',
      interfaz: 'Apply on interface (optional)',
      interfazDeMuestra: 'For example g0/0/0.10',
      direccion: 'Direction',
      direcciones: { in: 'in (into the router)', out: 'out (out of the router)' },
      vacia: 'Add a rule to build the list.',
      agregar: 'Add rule',
      regla: (n) => `Rule ${n}`,
      quitar: (n) => `Remove rule ${n}`,
      campoDe: (campo, n) => `${campo} of rule ${n}`,
      campos: {
        accion: 'Action',
        protocolo: 'Protocol',
        origen: 'Source',
        destino: 'Destination',
        puerto: 'Port',
        escritoOrigen: 'Source address',
        escritoDestino: 'Destination address',
      },
      acciones: { permit: 'permit (allow)', deny: 'deny (block)' },
      cualquiera: 'Any',
      escribir: 'Type it…',
      subred: (nombre, cidr) => `${nombre} (${cidr})`,
      subredQuitada: (nombre) => `${nombre} (no longer in the plan)`,
      direccionDeMuestra: '10.0.0.5 or 10.0.0.0/24',
      puertoDeMuestra: 'All',
    },
    comentario: 'Generated by NetPlanner',
    copiar: 'Copy',
    copiado: 'Copied',
    copiaFallida: 'The browser did not allow copying. The text is selected: copy it with Ctrl+C or from the menu.',
    consejos: 'Tips',
    enlaces: 'Links between routers',
    reglaDeEnlaces: 'Subnets of up to 2 hosts are treated as a link between two routers and get no VLAN.',
    enlace: (e) => `“${e.nombre}”: ${e.primera} on one router and ${e.segunda} on the other, mask ${e.mascara}`,
    soloEnlaces: 'Every subnet in this exercise is a link between routers, so there are no VLANs to configure.',
  },
  herramienta: {
    etiqueta: 'Tool',
    ipv4: 'IPv4 (VLSM)',
    ipv6: 'IPv6',
  },
  ipv6: {
    titulo: 'IPv6 subnets',
    ayuda: 'Splits an IPv6 prefix into subnets of the same size, in order.',
    prefijo: 'Prefix',
    prefijoDeMuestra: 'For example 2001:db8:acad::/48',
    nuevo: 'New prefix length',
    cantidad: 'How many to show (optional)',
    cantidadDeMuestra: `Up to ${numero(LIMITE_SUBREDES)}`,
    red: 'Prefix to split',
    tipo: 'Address type',
    tipos: {
      documentacion: 'Documentation (2001:db8::/32)',
      'enlace-local': 'Link-local (fe80::/10)',
      ula: 'ULA, private (fc00::/7)',
      multicast: 'Multicast (ff00::/8)',
      'unicast-global': 'Global unicast (2000::/3)',
      otro: 'Other',
    },
    total: 'Subnets in total',
    totalValor: (total, bits) => `${total.toLocaleString('en-US')} (2${superindice(bits)})`,
    truncado: (mostradas, total) => `Showing the first ${numero(mostradas)} of ${total.toLocaleString('en-US')}.`,
    tabla: 'IPv6 subnets',
    numero: '#',
    subred: 'Subnet',
  },
  practica: {
    modo: 'Mode',
    resolver: 'Solve',
    practicar: 'Practice',
    titulo: 'Practice the math',
    redADividir: 'Network to split:',
    ayuda:
      'The subnets come in the order VLSM assigns them, from largest to smallest. Type the network with its prefix, the first and last host and the broadcast.',
    hosts: (n: number) => `${numero(n)} ${n === 1 ? 'host' : 'hosts'}`,
    campos: { red: 'Network with prefix', primer: 'First host', ultimo: 'Last host', broadcast: 'Broadcast' },
    campoDe: (campo: string, nombre: string) => `${campo} of ${nombre}`,
    comprobar: 'Check',
    verRespuestas: 'Show answers',
    azar: 'Random exercise',
    bien: 'Correct',
    mal: 'Not right yet',
    pistas: {
      sinMascara: 'Add the prefix or the mask',
      wildcard: 'That is a wildcard; use the mask',
      mascara: 'The address is right; look at the prefix',
      direccion: 'The prefix is right; look at the network address',
      formatoRed: 'Write it like 192.168.1.0/24',
      formato: 'Not an IPv4 address',
      esLaRed: 'That is the network address',
      esElBroadcast: 'That is the broadcast address',
      esUnHost: "That is a host; the broadcast is the subnet's last address",
    },
    resultado: (bien: number, total: number) => `${bien} of ${total} correct`,
    revelado: 'The answers are below. Compare them with what you typed or try another exercise.',
    nombres: ['Sales', 'IT', 'Management', 'Accounting', 'Warehouse', 'Reception', 'Marketing', 'Support'],
  },
  compartir: {
    titulo: 'Share',
    ayuda: 'The exercise travels inside the link. Nothing is stored on a server.',
    boton: 'Share this exercise',
    copiado: 'Link copied',
    fallo: 'The browser did not allow copying the link. Copy it from here:',
    campo: 'Exercise link',
  },
  pie: {
    autor: 'Made by Rodx99.',
    codigo: 'Code on GitHub',
    privacidad: 'What you type never leaves your browser.',
    aviso: 'Independent project, not affiliated with Cisco.',
  },

  fallo(f: Fallo): string {
    switch (f.codigo) {
      case 'red-sin-prefijo':
        return `“${f.texto}” is missing its prefix or mask. Write it like 192.168.1.0/24.`
      case 'red-invalida':
        return `“${f.texto}” is not an IPv4 network. Write it like 192.168.1.0/24: four numbers from 0 to 255 and a prefix from 0 to 32.`
      case 'sin-subredes':
        return 'Add at least one subnet.'
      case 'sin-nombre':
        return `Subnet ${f.posicion} has no name.`
      case 'hosts-invalidos':
        return `“${f.nombre}” needs at least 1 host.`
      case 'nombre-repetido':
        return `More than one subnet is called “${f.nombre}”. Rename one of them.`
      case 'no-alcanza': {
        const faltante = `Not enough room: the plan takes ${numero(f.necesarias)} addresses and ${f.red} has ${numero(f.disponibles)}.`
        return f.prefijo === null ? faltante : `${faltante} It would fit in a /${f.prefijo} network or larger.`
      }
      case 'interfaz-invalida':
        return f.texto
          ? `“${f.texto}” is not a Cisco interface. Write it like g0/0/1 or GigabitEthernet0/0/1.`
          : 'Type the interface, for example g0/0/1.'
      case 'interfaz-no-ethernet':
        return `${f.interfaz} cannot carry several VLANs. Use an Ethernet interface.`
      case 'dns-invalido':
        return `“${f.texto}” is not an IPv4 address. Write the DNS like 8.8.8.8 or leave it empty.`
      case 'vlan-invalida':
        return `Type the VLAN for “${f.nombre}”: a number from 2 to 4094.`
      case 'vlan-reservada':
        return f.id === 1
          ? `VLAN 1 already exists on every switch. Choose another one for “${f.nombre}”.`
          : `VLAN ${f.id} is reserved, like all from 1002 to 1005. Choose another one for “${f.nombre}”.`
      case 'vlan-repetida':
        return `“${f.otra}” and “${f.nombre}” have the same VLAN, ${f.id}. Change one of them.`
      case 'router-id-invalido':
        return f.texto
          ? `“${f.texto}” is not a router ID. Write it as an IPv4 address, like 1.1.1.1.`
          : 'Write the router ID, like 1.1.1.1.'
      case 'router-id-cero':
        return 'The router ID cannot be 0.0.0.0. Use another one, like 1.1.1.1.'
      case 'ospf-proceso-invalido':
        return 'The OSPF process number goes from 1 to 65535.'
      case 'pasiva-invalida':
        return `“${f.texto}” is not a Cisco interface. Write it like g0/0/0.10.`
      case 'pasiva-repetida':
        return `The passive interface ${f.interfaz} is repeated.`
      case 'redes-solapadas':
        return `The networks ${f.una} and ${f.otra} overlap.`
      case 'acl-nombre-invalido':
        return f.texto
          ? `“${f.texto}” cannot be an ACL name. Use one word without accents or spaces, up to 32 characters, or a number.`
          : 'Write the name or number of the ACL.'
      case 'acl-sin-reglas':
        return 'Add at least one rule.'
      case 'acl-puerto-invalido':
        return `Rule ${f.regla}: the port goes from 1 to 65535.`
      case 'acl-comentario-invalido':
        return `Rule ${f.regla}: the remark can only have letters without accents, numbers, spaces and . , : ( ) / + - _`
      case 'acl-interfaz-invalida':
        return f.texto
          ? `“${f.texto}” is not a Cisco interface. Write it like g0/0/0 or g0/0/0.10.`
          : 'Write the interface where the ACL is applied, like g0/0/0.10.'
      case 'acl-numero-fuera-de-rango':
        return f.tipo === 'estandar'
          ? 'A numbered standard ACL uses numbers 1-99 or 1300-1999.'
          : 'A numbered extended ACL uses numbers 100-199 or 2000-2699.'
      case 'acl-direccion-invalida':
        return f.texto
          ? `Rule ${f.regla}: “${f.texto}” is not an address. Write any, an IP like 10.0.0.5 or a network like 192.168.10.0/24.`
          : `Rule ${f.regla}: the address is missing. Write any, an IP like 10.0.0.5 or a network like 192.168.10.0/24.`
      case 'acl-bits-de-host':
        return `Rule ${f.regla}: “${f.texto}” is not a network address. Did you mean ${f.red}?`
      case 'acl-estandar-solo-origen':
        return `Rule ${f.regla}: a standard ACL only filters by source. To filter by destination, protocol or port, use an extended one.`
      case 'acl-sin-destino':
        return `Rule ${f.regla}: an extended ACL needs a destination.`
      case 'acl-hasta-sin-puerto':
        return `Rule ${f.regla}: the end of the range needs the start port.`
      case 'acl-puerto-sin-tcp-udp':
        return `Rule ${f.regla}: only tcp and udp filter by port.`
      case 'acl-puertos-invertidos':
        return `Rule ${f.regla}: the port range ${f.desde}-${f.hasta} is backwards.`
      case 'ipv6-sin-prefijo':
        return f.texto
          ? `“${f.texto}” is missing the prefix length. Write it like 2001:db8:acad::/48.`
          : 'Write the IPv6 prefix, like 2001:db8:acad::/48.'
      case 'ipv6-invalida':
        return `“${f.texto}” is not an IPv6 prefix. Write it like 2001:db8:acad::/48: up to eight groups of four hex digits and a prefix length from 0 to 128.`
      case 'ipv6-nuevo-prefijo':
        return f.desde > 128
          ? 'A /128 is a single address: it cannot be split further.'
          : `The new prefix length goes from /${f.desde} to /128.`
      case 'ipv6-cantidad':
        return `The count goes from 1 to ${numero(LIMITE_SUBREDES)}. Leave it empty to see the first ones.`
    }
  },

  consejo(c: Consejo): string {
    switch (c.codigo) {
      case 'subred-llena':
        return `“${c.nombre}” asks for ${numero(c.hosts)} hosts and its subnet has exactly ${numero(c.hosts)} usable addresses. One goes to the router, which leaves room for ${numero(c.hosts - 1)}. If your exercise does not count the router, ask for ${numero(c.hosts + 1)}.`
      case 'conectar':
        return `Connect ${c.router} on the router to ${c.troncal} on the switch, which is the trunk port.`
      case 'sin-dns':
        return 'Without DNS, devices get an IP but cannot find others by name. You can add it above.'
      case 'puertos-de-acceso':
        return `The ports where you plug in the devices still need a VLAN. For example, to put fa0/1 in “${c.nombre}”:`
      case 'nativa-uno':
        return 'The trunk port uses native VLAN 1. That is fine for practice; on a real network, change it to an unused VLAN to prevent VLAN hopping attacks.'
      case 'vlan-extendida':
        return 'Before pasting: VLANs from 1006 up can only be created with the switch in transparent mode. Type “vtp mode transparent” in configuration mode, or use numbers up to 1001.'
      case 'isl':
        return `If your switch is a 3560 or another one that also supports ISL, check “${CASILLA_DOT1Q}” above: it adds “switchport trunk encapsulation dot1q” before “switchport mode trunk”.`
      case 'dot1q':
        return `If your switch is a 2960 or a 2950, uncheck “${CASILLA_DOT1Q}”: they only use 802.1Q and reject “switchport trunk encapsulation dot1q”.`
      case 'ospf-varias-areas':
        return `You use several areas (${c.areas.join(', ')}): the router becomes an ABR. Single-area OSPF only uses area 0.`
      case 'ospf-area-no-cero':
        return 'Single-area OSPF uses area 0 (the backbone).'
      case 'ospf-ancho-de-banda':
        return 'Set the same “auto-cost reference-bandwidth” on every OSPF router, or the metrics will not match.'
      case 'ospf-sin-pasivas':
        return `Without passive interfaces, the router also sends OSPF messages to the LANs, where no other router is listening. Check “${CASILLA_PASIVAS}” to avoid it.`
      case 'acl-regla-tapada':
        return `Rule ${c.regla} is never checked: rule ${c.por} already decides that traffic. Move it up or delete it.`
      case 'acl-solo-deny':
        return 'Every rule is a deny: with the implicit deny at the end, the ACL blocks all traffic. Add a permit at the end if you want to let the rest through.'
      case 'acl-ubicacion':
        return c.tipo === 'estandar'
          ? 'Apply standard ACLs as close to the destination as you can: they only look at the source and, near the source, would block more than you want.'
          : 'Apply extended ACLs as close to the source as you can, to drop the traffic before it crosses the network.'
    }
  },
}
