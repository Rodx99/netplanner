import type { Fallo } from '../dominio/errores.ts'
import type { Explicacion } from '../dominio/explicacion.ts'
import type { SubredAsignada } from '../dominio/vlsm.ts'
import type { Consejo, Enlace } from '../ios/configuracion.ts'
import { superindice } from './formato.ts'
import { LIMITE_SUBREDES } from '../dominio/ipv6.ts'

const numero = (n: number) => n.toLocaleString('es-BO')
// La casilla y los consejos que la nombran usan el mismo texto.
const CASILLA_DOT1Q = 'Mi switch es un 3560 (o admite ISL)'
const CASILLA_PASIVAS = 'Interfaces LAN pasivas'

export const es = {
  numero,
  documento: 'NetPlanner · VLSM paso a paso y configuración Cisco',
  ejemplo: {
    red: '192.168.10.0/24',
    subredes: [
      { nombre: 'TI', hosts: '100' },
      { nombre: 'Ventas', hosts: '50' },
      { nombre: 'Gerencia', hosts: '20' },
      { nombre: 'Enlace-R1-R2', hosts: '2' },
    ],
  },
  cabecera: {
    subtitulo: 'Plan VLSM',
    subtituloIpv6: 'Subredes IPv6',
    descripcionIpv6: 'Escribe un prefijo IPv6 y mira en qué subredes se divide y cuántas hay.',
    descripcion: 'Escribe tu ejercicio y mira las subredes, la cuenta paso a paso y la configuración para Packet Tracer.',
    idioma: 'Idioma',
  },
  formulario: {
    titulo: 'Red y subredes',
    ayuda: 'Viene con un ejemplo. Cámbialo por tu ejercicio.',
    red: 'Red',
    subredes: 'Subredes que necesitas',
    nombre: 'Nombre',
    hosts: 'Hosts',
    nombreDe: (n: number) => `Nombre de la subred ${n}`,
    hostsDe: (n: number) => `Hosts de la subred ${n}`,
    quitar: 'Quitar',
    quitarA: (nombre: string, n: number) => `Quitar ${nombre || `subred ${n}`}`,
    agregar: 'Agregar subred',
    calcular: 'Calcular plan',
  },
  resultados: {
    listo: (subredes: number, uso: number) =>
      `Plan calculado: ${subredes} ${subredes === 1 ? 'subred' : 'subredes'}, ${numero(uso)} % de la red en uso.`,
    viejo: 'Cambiaste el ejercicio y este plan es del anterior.',
    actualizar: 'Actualizar plan',
    linkDanado: 'El link está incompleto o dañado, así que te mostramos un ejemplo.',
    otroEjercicio: 'Se abrió otro ejercicio desde la dirección de la página.',
    volverAlAnterior: 'Volver al anterior',
  },
  resumen: {
    titulo: 'Resumen',
    red: 'Red',
    enUso: 'Direcciones en uso',
    de: (usadas: number, total: number) => `${numero(usadas)} de ${numero(total)}`,
    porcentaje: (n: number) => `${numero(n)} %`,
    libres: 'Libres para crecer',
    sobrantes: 'Hosts de más',
    porRedondeo: 'por redondear a potencias de 2',
    bloques: 'Bloques libres',
  },
  mapa: {
    titulo: 'Mapa de direcciones',
    ayuda: 'El ancho de cada bloque es proporcional a su tamaño.',
    senalar: 'Toca o señala un bloque para ver su detalle.',
    libre: 'libre',
    bloqueLibre: (cidr: string) => `Libre: ${cidr}`,
    subred: (s: SubredAsignada) =>
      `${s.nombre}: ${s.red}/${s.prefijo}, ${numero(s.hosts_utiles)} hosts útiles`,
  },
  tabla: {
    titulo: 'Subredes asignadas',
    nombre: 'Nombre',
    pedidos: 'Pedidos',
    utiles: 'Útiles',
    red: 'Red',
    mascara: 'Máscara',
    rango: 'Rango utilizable',
    hasta: 'hasta ',
    broadcast: 'Broadcast',
  },
  pasos: {
    titulo: 'Cómo se calcula',
    orden:
      'Se va de la subred más grande a la más chica, porque cada bloque tiene que empezar en un múltiplo de su tamaño: uno de 64 solo puede empezar en .0, .64, .128 o .192. En ese orden encajan sin dejar huecos.',
    etiquetas: {
      necesarias: 'Direcciones',
      bloque: 'Bloque',
      prefijo: 'Prefijo',
      comienzo: 'Empieza en',
      resultado: 'Hosts',
    },
    necesarias: (e: Explicacion) => {
      const { hosts_solicitados: hosts } = e.subred
      return `${numero(hosts)} ${hosts === 1 ? 'host' : 'hosts'} + red + broadcast = ${numero(e.necesarias)}`
    },
    bloque: (e: Explicacion) =>
      `${numero(e.necesarias)} entran en un bloque de ${numero(e.bloque)}, que es 2${superindice(e.bits)}`,
    prefijo: (e: Explicacion) => `32 − ${e.bits} = /${e.subred.prefijo}, máscara ${e.subred.mascara}`,
    comienzo: (e: Explicacion) =>
      e.anterior
        ? `${e.subred.red}, justo después del broadcast anterior (${e.anterior})`
        : `${e.subred.red}, al principio de la red`,
    resultado: (e: Explicacion) =>
      `de ${e.subred.primer_host} a ${e.subred.ultimo_host}, con broadcast ${e.subred.broadcast}`,
  },
  configuracion: {
    titulo: 'Configuración para Packet Tracer',
    ayuda: 'Cada subred es una VLAN y el router usa la primera dirección útil de cada una.',
    subred: 'Subred',
    vlan: 'VLAN',
    vlanDe: (nombre: string) => `VLAN de ${nombre}`,
    gateway: 'IP del router',
    interfaces: { router: 'Interfaz del router', troncal: 'Puerto troncal del switch' },
    otraInterfaz: 'Otra interfaz…',
    otras: { router: 'Otra interfaz del router', troncal: 'Otro puerto del switch' },
    dns: 'DNS (opcional)',
    dot1q: CASILLA_DOT1Q,
    dnsDeMuestra: 'Por ejemplo 8.8.8.8',
    equipo: 'Equipo',
    equipos: { router: 'Router', switch: 'Switch', ospf: 'OSPF', acl: 'ACL' },
    bloqueDe: {
      router: 'Configuración del router',
      switch: 'Configuración del switch',
      ospf: 'Configuración de OSPF',
      acl: 'Configuración de la ACL',
    },
    comoPegar: {
      router:
        'Pégalo en la pestaña CLI del router. Si antes pregunta «Would you like to enter the initial configuration dialog?», responde no.',
      switch: 'Pégalo en la pestaña CLI del switch.',
      ospf: 'Pégalo en la pestaña CLI del router, después de la configuración de la pestaña Router.',
      acl: 'Pégalo en la pestaña CLI del router. Sin interfaz, la lista queda creada pero no filtra nada.',
    },
    ospf: {
      ayuda: 'Anuncia todas las subredes del plan, también los enlaces, en el área 0.',
      routerId: 'Router-id',
      proceso: 'Proceso OSPF',
      pasivas: CASILLA_PASIVAS,
      rutaPorDefecto: 'Anunciar la ruta por defecto',
    },
    acl: {
      ayuda: 'Las reglas se revisan de arriba abajo y la primera que coincide decide. Al final hay un deny implícito.',
      tipo: 'Tipo de ACL',
      tipos: { extendida: 'Extendida', estandar: 'Estándar' },
      nombre: 'Nombre o número',
      interfaz: 'Aplicar en la interfaz (opcional)',
      interfazDeMuestra: 'Por ejemplo g0/0/0.10',
      direccion: 'Sentido',
      direcciones: { in: 'in (entra al router)', out: 'out (sale del router)' },
      vacia: 'Agrega una regla para armar la lista.',
      agregar: 'Agregar regla',
      regla: (n: number) => `Regla ${n}`,
      quitar: (n: number) => `Quitar la regla ${n}`,
      campoDe: (campo: string, n: number) => `${campo} de la regla ${n}`,
      campos: {
        accion: 'Acción',
        protocolo: 'Protocolo',
        origen: 'Origen',
        destino: 'Destino',
        puerto: 'Puerto',
        escritoOrigen: 'Dirección de origen',
        escritoDestino: 'Dirección de destino',
      },
      acciones: { permit: 'permit (pasa)', deny: 'deny (bloquea)' },
      cualquiera: 'Cualquiera (any)',
      escribir: 'Escribir…',
      subred: (nombre: string, cidr: string) => `${nombre} (${cidr})`,
      subredQuitada: (nombre: string) => `${nombre} (ya no está en el plan)`,
      direccionDeMuestra: '10.0.0.5 o 10.0.0.0/24',
      puertoDeMuestra: 'Todos',
    },
    comentario: 'Generado por NetPlanner',
    copiar: 'Copiar',
    copiado: 'Copiado',
    copiaFallida: 'El navegador no dejó copiar. El texto quedó seleccionado: cópialo con Ctrl+C o desde el menú.',
    consejos: 'Consejos',
    enlaces: 'Enlaces entre routers',
    reglaDeEnlaces: 'Las subredes de hasta 2 hosts se toman como enlace entre dos routers y no llevan VLAN.',
    enlace: (e: Enlace) => `«${e.nombre}»: ${e.primera} en un router y ${e.segunda} en el otro, máscara ${e.mascara}`,
    soloEnlaces: 'Todas las subredes de este ejercicio son enlaces entre routers, así que no hay VLAN que configurar.',
  },
  herramienta: {
    etiqueta: 'Herramienta',
    ipv4: 'IPv4 (VLSM)',
    ipv6: 'IPv6',
  },
  ipv6: {
    titulo: 'Subredes IPv6',
    ayuda: 'Reparte un prefijo IPv6 en subredes del mismo tamaño, en orden.',
    prefijo: 'Prefijo',
    prefijoDeMuestra: 'Por ejemplo 2001:db8:acad::/48',
    nuevo: 'Nuevo prefijo',
    cantidad: 'Cuántas mostrar (opcional)',
    cantidadDeMuestra: `Hasta ${numero(LIMITE_SUBREDES)}`,
    red: 'Prefijo a dividir',
    tipo: 'Tipo de dirección',
    tipos: {
      documentacion: 'Documentación (2001:db8::/32)',
      'enlace-local': 'Enlace local (fe80::/10)',
      ula: 'ULA, privada (fc00::/7)',
      multicast: 'Multicast (ff00::/8)',
      'unicast-global': 'Unicast global (2000::/3)',
      otro: 'Otro',
    },
    total: 'Subredes en total',
    totalValor: (total: bigint, bits: number) => `${total.toLocaleString('es-BO')} (2${superindice(bits)})`,
    truncado: (mostradas: number, total: bigint) =>
      `Se muestran las primeras ${numero(mostradas)} de ${total.toLocaleString('es-BO')}.`,
    tabla: 'Subredes IPv6',
    numero: 'N.º',
    subred: 'Subred',
  },
  practica: {
    modo: 'Modo',
    resolver: 'Resolver',
    practicar: 'Practicar',
    titulo: 'Practica la cuenta',
    redADividir: 'Red a dividir:',
    ayuda:
      'Las subredes van en el orden en que las asigna VLSM, de la más grande a la más chica. Escribe la red con su prefijo, el primer y el último host y el broadcast.',
    hosts: (n: number) => `${numero(n)} ${n === 1 ? 'host' : 'hosts'}`,
    campos: { red: 'Red con prefijo', primer: 'Primer host', ultimo: 'Último host', broadcast: 'Broadcast' },
    campoDe: (campo: string, nombre: string) => `${campo} de ${nombre}`,
    comprobar: 'Comprobar',
    verRespuestas: 'Ver respuestas',
    azar: 'Ejercicio al azar',
    bien: 'Bien',
    mal: 'Revisa este dato',
    pistas: {
      sinMascara: 'Falta el prefijo o la máscara',
      wildcard: 'Esa es la wildcard; va la máscara',
      mascara: 'La dirección va bien; revisa el prefijo',
      direccion: 'El prefijo va bien; revisa la dirección de red',
      formatoRed: 'Escríbela como 192.168.1.0/24',
      formato: 'No es una dirección IPv4',
      esLaRed: 'Esa es la dirección de red',
      esElBroadcast: 'Esa es la de broadcast',
      esUnHost: 'Esa es la de un host; el broadcast es la última de la subred',
    },
    resultado: (bien: number, total: number) => `${bien} de ${total} bien`,
    revelado: 'Abajo están las respuestas. Compáralas con lo que escribiste o prueba con otro ejercicio.',
    nombres: ['Ventas', 'TI', 'Gerencia', 'Contabilidad', 'Bodega', 'Recepción', 'Marketing', 'Soporte'],
  },
  compartir: {
    titulo: 'Compartir',
    ayuda: 'El ejercicio viaja dentro del link. No se guarda en ningún servidor.',
    boton: 'Compartir este ejercicio',
    copiado: 'Link copiado',
    fallo: 'El navegador no dejó copiar el link. Cópialo de aquí:',
    campo: 'Link del ejercicio',
  },
  pie: {
    autor: 'Hecho por Rodx99.',
    codigo: 'Código en GitHub',
    privacidad: 'Lo que escribes no sale de tu navegador.',
    aviso: 'Proyecto independiente, sin relación con Cisco.',
  },

  fallo(f: Fallo): string {
    switch (f.codigo) {
      case 'red-sin-prefijo':
        return `A «${f.texto}» le falta el prefijo o la máscara. Escríbela como 192.168.1.0/24.`
      case 'red-invalida':
        return `«${f.texto}» no es una red IPv4. Escríbela como 192.168.1.0/24: cuatro números de 0 a 255 y un prefijo de 0 a 32.`
      case 'sin-subredes':
        return 'Agrega al menos una subred.'
      case 'sin-nombre':
        return `La subred ${f.posicion} no tiene nombre.`
      case 'hosts-invalidos':
        return `«${f.nombre}» necesita al menos 1 host.`
      case 'nombre-repetido':
        return `Hay más de una subred llamada «${f.nombre}». Cambia el nombre de una.`
      case 'no-alcanza': {
        const faltante = `No alcanza: el plan ocupa ${numero(f.necesarias)} direcciones y ${f.red} tiene ${numero(f.disponibles)}.`
        return f.prefijo === null ? faltante : `${faltante} Entraría en una red /${f.prefijo} o más grande.`
      }
      case 'interfaz-invalida':
        return f.texto
          ? `«${f.texto}» no es una interfaz de Cisco. Escríbela como g0/0/1 o GigabitEthernet0/0/1.`
          : 'Escribe la interfaz, por ejemplo g0/0/1.'
      case 'interfaz-no-ethernet':
        return `${f.interfaz} no puede llevar varias VLAN. Usa una interfaz Ethernet.`
      case 'dns-invalido':
        return `«${f.texto}» no es una dirección IPv4. Escribe el DNS como 8.8.8.8 o déjalo vacío.`
      case 'vlan-invalida':
        return `Escribe la VLAN de «${f.nombre}»: un número de 2 a 4094.`
      case 'vlan-reservada':
        return f.id === 1
          ? `La VLAN 1 ya existe en todo switch. Elige otra para «${f.nombre}».`
          : `La VLAN ${f.id} está reservada, como todas de la 1002 a la 1005. Elige otra para «${f.nombre}».`
      case 'vlan-repetida':
        return `«${f.otra}» y «${f.nombre}» tienen la misma VLAN, la ${f.id}. Cambia una de las dos.`
      case 'router-id-invalido':
        return f.texto
          ? `«${f.texto}» no es un router-id. Escríbelo como una dirección IPv4, por ejemplo 1.1.1.1.`
          : 'Escribe el router-id, por ejemplo 1.1.1.1.'
      case 'router-id-cero':
        return 'El router-id no puede ser 0.0.0.0. Usa otro, por ejemplo 1.1.1.1.'
      case 'ospf-proceso-invalido':
        return 'El número de proceso OSPF va de 1 a 65535.'
      case 'pasiva-invalida':
        return `«${f.texto}» no es una interfaz de Cisco. Escríbela como g0/0/0.10.`
      case 'pasiva-repetida':
        return `La interfaz pasiva ${f.interfaz} está repetida.`
      case 'redes-solapadas':
        return `Las redes ${f.una} y ${f.otra} se solapan.`
      case 'acl-nombre-invalido':
        return f.texto
          ? `«${f.texto}» no sirve como nombre de ACL. Usa una palabra sin tildes ni espacios, de hasta 32 caracteres, o un número.`
          : 'Escribe el nombre o el número de la ACL.'
      case 'acl-sin-reglas':
        return 'Agrega al menos una regla.'
      case 'acl-puerto-invalido':
        return `Regla ${f.regla}: el puerto va de 1 a 65535.`
      case 'acl-comentario-invalido':
        return `Regla ${f.regla}: el comentario solo puede tener letras sin tildes, números, espacios y . , : ( ) / + - _`
      case 'acl-interfaz-invalida':
        return f.texto
          ? `«${f.texto}» no es una interfaz de Cisco. Escríbela como g0/0/0 o g0/0/0.10.`
          : 'Escribe la interfaz donde se aplica la ACL, por ejemplo g0/0/0.10.'
      case 'acl-numero-fuera-de-rango':
        return f.tipo === 'estandar'
          ? 'Una ACL estándar numerada usa los números 1-99 o 1300-1999.'
          : 'Una ACL extendida numerada usa los números 100-199 o 2000-2699.'
      case 'acl-direccion-invalida':
        return f.texto
          ? `Regla ${f.regla}: «${f.texto}» no es una dirección. Escribe any, una IP como 10.0.0.5 o una red como 192.168.10.0/24.`
          : `Regla ${f.regla}: falta la dirección. Escribe any, una IP como 10.0.0.5 o una red como 192.168.10.0/24.`
      case 'acl-bits-de-host':
        return `Regla ${f.regla}: «${f.texto}» no es una dirección de red. ¿Quisiste decir ${f.red}?`
      case 'acl-estandar-solo-origen':
        return `Regla ${f.regla}: una ACL estándar solo filtra por origen. Para filtrar por destino, protocolo o puerto, usa una extendida.`
      case 'acl-sin-destino':
        return `Regla ${f.regla}: una ACL extendida necesita destino.`
      case 'acl-hasta-sin-puerto':
        return `Regla ${f.regla}: el final del rango necesita el puerto de inicio.`
      case 'acl-puerto-sin-tcp-udp':
        return `Regla ${f.regla}: solo tcp y udp filtran por puerto.`
      case 'acl-puertos-invertidos':
        return `Regla ${f.regla}: el rango de puertos ${f.desde}-${f.hasta} está al revés.`
      case 'ipv6-sin-prefijo':
        return f.texto
          ? `A «${f.texto}» le falta el prefijo. Escríbelo como 2001:db8:acad::/48.`
          : 'Escribe el prefijo IPv6, por ejemplo 2001:db8:acad::/48.'
      case 'ipv6-invalida':
        return `«${f.texto}» no es un prefijo IPv6. Escríbelo como 2001:db8:acad::/48: hasta ocho grupos de cuatro cifras hexadecimales y un prefijo de 0 a 128.`
      case 'ipv6-nuevo-prefijo':
        return f.desde > 128
          ? 'Un /128 es una sola dirección: no se puede dividir más.'
          : `El nuevo prefijo va de /${f.desde} a /128.`
      case 'ipv6-cantidad':
        return `La cantidad va de 1 a ${numero(LIMITE_SUBREDES)}. Déjala vacía para ver las primeras.`
    }
  },

  consejo(c: Consejo): string {
    switch (c.codigo) {
      case 'subred-llena':
        return `«${c.nombre}» pide ${numero(c.hosts)} hosts y su subred tiene justo ${numero(c.hosts)} direcciones útiles. Una es para el router, así que queda lugar para ${numero(c.hosts - 1)}. Si tu ejercicio no cuenta al router, pide ${numero(c.hosts + 1)}.`
      case 'conectar':
        return `Conecta ${c.router} del router con ${c.troncal} del switch, que es el puerto troncal.`
      case 'sin-dns':
        return 'Sin DNS, los equipos reciben su IP pero no encuentran a otros por nombre. Puedes agregarlo arriba.'
      case 'puertos-de-acceso':
        return `Falta asignar los puertos donde conectas los equipos. Por ejemplo, para poner fa0/1 en «${c.nombre}»:`
      case 'nativa-uno':
        return 'El puerto troncal usa la VLAN nativa 1. Para practicar está bien; en una red real conviene cambiarla por una sin uso, para evitar ataques de VLAN hopping.'
      case 'vlan-extendida':
        return 'Antes de pegar: las VLAN de la 1006 en adelante solo se crean con el switch en modo transparente. Escribe «vtp mode transparent» en modo configuración, o usa números hasta el 1001.'
      case 'isl':
        return `Si tu switch es un 3560 u otro que también admite ISL, marca «${CASILLA_DOT1Q}» arriba: así se agrega «switchport trunk encapsulation dot1q» antes de «switchport mode trunk».`
      case 'dot1q':
        return `Si tu switch es un 2960 o un 2950, desmarca «${CASILLA_DOT1Q}»: esos solo usan 802.1Q y rechazan «switchport trunk encapsulation dot1q».`
      case 'ospf-varias-areas':
        return `Usas varias áreas (${c.areas.join(', ')}): el router queda como ABR. OSPF de área única usa solo el área 0.`
      case 'ospf-area-no-cero':
        return 'En OSPF de área única se usa el área 0 (backbone).'
      case 'ospf-ancho-de-banda':
        return 'Configura el mismo «auto-cost reference-bandwidth» en todos los routers OSPF, o las métricas no serán coherentes.'
      case 'ospf-sin-pasivas':
        return `Sin interfaces pasivas, el router también manda mensajes de OSPF a las LAN, donde no hay otro router que los escuche. Marca «${CASILLA_PASIVAS}» para evitarlo.`
      case 'acl-regla-tapada':
        return `La regla ${c.regla} nunca se evalúa: la regla ${c.por} ya decide ese tráfico. Muévela más arriba o bórrala.`
      case 'acl-solo-deny':
        return 'Todas las reglas son deny: por el deny implícito del final, la ACL bloquea todo el tráfico. Agrega un permit al final si quieres dejar pasar el resto.'
      case 'acl-ubicacion':
        return c.tipo === 'estandar'
          ? 'Aplica las ACL estándar lo más cerca posible del destino: solo miran el origen y, cerca del origen, bloquearían más de lo que quieres.'
          : 'Aplica las ACL extendidas lo más cerca posible del origen, para descartar el tráfico antes de que cruce la red.'
    }
  },
}

export type Textos = typeof es
