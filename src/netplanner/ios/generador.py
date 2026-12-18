"""Generadores de configuración Cisco IOS: VLAN, router-on-a-stick, DHCP y OSPF."""

from ipaddress import IPv4Address, IPv4Network

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.interfaces import FISICAS, tipo_de_interfaz
from netplanner.dominio.ipv4 import parsear_direccion, parsear_interfaz, rango_de_hosts
from netplanner.dominio.solapamiento import relacion
from netplanner.ios import modelos as m
from netplanner.ios.acl import generar_acl
from netplanner.ios.render import ConfigGenerada, renderizar

__all__ = ["generar_acl", "generar_dhcp", "generar_ospf", "generar_router_on_a_stick", "generar_vlan"]

_VLAN_RESERVADAS = range(1002, 1006)


def compactar_vlans(ids: list[int]) -> str:
    """[12, 10, 11, 20] -> '10-12,20', el formato de 'switchport trunk allowed vlan'."""
    ordenados = sorted(set(ids))
    tramos: list[list[int]] = []
    for i in ordenados:
        if tramos and i == tramos[-1][-1] + 1:
            tramos[-1].append(i)
        else:
            tramos.append([i])
    return ",".join(f"{t[0]}-{t[-1]}" if len(t) > 2 else ",".join(map(str, t)) for t in tramos)


def _sin_repetidos[T](valores: list[T], mensaje: str) -> None:
    vistos: set[T] = set()
    for v in valores:
        if v in vistos:
            raise ErrorDeDominio(mensaje.format(v))
        vistos.add(v)


def _sin_solapamientos(redes: list[tuple[str, IPv4Network]]) -> None:
    for i, (nombre_a, a) in enumerate(redes):
        for nombre_b, b in redes[i + 1 :]:
            if relacion(a, b):
                raise ErrorDeDominio(f"Las redes de {nombre_a} ({a}) y {nombre_b} ({b}) se solapan.")


# ---------- VLAN ----------


def generar_vlan(c: m.ConfigVlan) -> ConfigGenerada:
    ids = [v.id for v in c.vlans]
    _sin_repetidos(ids, "La VLAN {} está repetida.")
    for i in ids:
        if i == 1:
            raise ErrorDeDominio("La VLAN 1 ya existe en todo switch y no se puede crear ni renombrar.")
        if i in _VLAN_RESERVADAS:
            raise ErrorDeDominio(f"La VLAN {i} está reservada (1002-1005).")

    definidas = {1, *ids}
    interfaces = [p.interfaz for p in c.acceso] + [t.interfaz for t in c.troncales]
    _sin_repetidos(interfaces, "La interfaz {} aparece más de una vez.")
    for nombre in interfaces:
        if tipo_de_interfaz(nombre) not in FISICAS:
            raise ErrorDeDominio(f"{nombre} no es un puerto de switch.")

    advertencias: list[str] = []
    for p in c.acceso:
        if p.vlan not in definidas:
            raise ErrorDeDominio(f"{p.interfaz} usa la VLAN {p.vlan}, que no está en la lista de VLAN.")
    for t in c.troncales:
        faltantes = sorted(set(t.permitidas or []) - definidas)
        if faltantes:
            raise ErrorDeDominio(f"La troncal {t.interfaz} permite VLAN no definidas: {faltantes}.")
        if t.nativa not in definidas:
            raise ErrorDeDominio(f"La VLAN nativa {t.nativa} de {t.interfaz} no está definida.")
        if t.nativa == 1:
            advertencias.append(
                f"La troncal {t.interfaz} usa la VLAN nativa 1: cámbiala por una VLAN sin "
                "uso para evitar ataques de VLAN hopping."
            )
        elif t.permitidas and t.nativa not in t.permitidas:
            advertencias.append(f"La VLAN nativa {t.nativa} no está entre las permitidas en {t.interfaz}.")
    if any(not t.encapsulacion_dot1q for t in c.troncales):
        advertencias.append(
            "En switches que también admiten ISL (p. ej. Catalyst 3560) usa \"encapsulacion_dot1q\": true "
            "en la troncal: agrega 'switchport trunk encapsulation dot1q' antes de 'switchport mode trunk'."
        )

    troncales = [
        {
            "interfaz": t.interfaz,
            "nativa": t.nativa,
            "permitidas": compactar_vlans(t.permitidas) if t.permitidas else None,
            "encapsulacion_dot1q": t.encapsulacion_dot1q,
        }
        for t in c.troncales
    ]
    return renderizar(
        "vlan.j2", advertencias, hostname=c.hostname, vlans=c.vlans, acceso=c.acceso, troncales=troncales
    )


# ---------- Router-on-a-stick ----------


def _ip_de_gateway(texto: str, donde: str) -> tuple[IPv4Address, IPv4Network]:
    interfaz = parsear_interfaz(texto)
    red = interfaz.network
    if red.prefixlen > 30:
        raise ErrorDeDominio(f"El gateway de {donde} necesita una red de /30 o más grande.")
    if interfaz.ip in (red.network_address, red.broadcast_address):
        raise ErrorDeDominio(f"{interfaz.ip} es la dirección de red o de broadcast de {red}, no un host.")
    return interfaz.ip, red


def generar_router_on_a_stick(c: m.ConfigRouterOnAStick) -> ConfigGenerada:
    if tipo_de_interfaz(c.interfaz) not in FISICAS:
        raise ErrorDeDominio(f"{c.interfaz} no admite subinterfaces 802.1Q; usa una interfaz Ethernet.")
    _sin_repetidos([s.vlan for s in c.subinterfaces], "La VLAN {} tiene más de una subinterfaz.")
    if sum(s.nativa for s in c.subinterfaces) > 1:
        raise ErrorDeDominio("Solo una subinterfaz puede ser la VLAN nativa.")

    subinterfaces = []
    redes: list[tuple[str, IPv4Network]] = []
    for s in c.subinterfaces:
        ip, red = _ip_de_gateway(s.gateway, f"la VLAN {s.vlan}")
        redes.append((f"la VLAN {s.vlan}", red))
        subinterfaces.append(
            {
                "vlan": s.vlan,
                "descripcion": s.descripcion,
                "nativa": s.nativa,
                "ip": ip,
                "mascara": red.netmask,
            }
        )
    _sin_solapamientos(redes)

    advertencias = ["El puerto del switch conectado al router debe estar en modo troncal."]
    return renderizar(
        "router_on_a_stick.j2",
        advertencias,
        hostname=c.hostname,
        interfaz=c.interfaz,
        subinterfaces=subinterfaces,
    )


# ---------- DHCP ----------


def _dentro(ip: IPv4Address, red: IPv4Network, pool: str) -> IPv4Address:
    primero, ultimo, _ = rango_de_hosts(red)
    if not primero <= ip <= ultimo:
        raise ErrorDeDominio(f"{ip} no es un host de la red {red} del pool {pool}.")
    return ip


def _pool(p: m.PoolDhcp) -> dict[str, object]:
    red = parsear_interfaz(p.red).network
    if red.prefixlen > 30:
        raise ErrorDeDominio(f"La red del pool {p.nombre} debe ser /30 o más grande.")
    gateway = _dentro(parsear_direccion(p.gateway), red, p.nombre)

    rangos: list[tuple[IPv4Address, IPv4Address]] = []
    for e in p.excluidas:
        desde = _dentro(parsear_direccion(e.desde), red, p.nombre)
        hasta = _dentro(parsear_direccion(e.hasta), red, p.nombre) if e.hasta else desde
        if hasta < desde:
            raise ErrorDeDominio(f"El rango excluido {desde} - {hasta} está invertido.")
        rangos.append((desde, hasta))
    if p.excluir_gateway and not any(d <= gateway <= h for d, h in rangos):
        rangos.insert(0, (gateway, gateway))

    return {
        "nombre": p.nombre,
        "red": red.network_address,
        "mascara": red.netmask,
        "gateway": gateway,
        "dns": [parsear_direccion(d) for d in p.dns],
        "dominio": p.dominio,
        "arrendamiento_dias": p.arrendamiento_dias,
        "excluidas": [str(d) if d == h else f"{d} {h}" for d, h in rangos],
        "_red": red,
    }


def generar_dhcp(c: m.ConfigDhcp) -> ConfigGenerada:
    _sin_repetidos([p.nombre.casefold() for p in c.pools], "El pool '{}' está repetido.")
    pools = [_pool(p) for p in c.pools]
    _sin_solapamientos([(f"el pool {p['nombre']}", p["_red"]) for p in pools])  # type: ignore[misc]

    advertencias = [
        f"El pool {p.nombre} no entrega servidor DNS: los clientes no podrán resolver nombres."
        for p in c.pools
        if not p.dns
    ]
    return renderizar("dhcp.j2", advertencias, hostname=c.hostname, pools=pools)


# ---------- OSPF ----------


def generar_ospf(c: m.ConfigOspf) -> ConfigGenerada:
    router_id = parsear_direccion(c.router_id)
    if router_id == IPv4Address("0.0.0.0"):  # noqa: S104 - es un valor a rechazar, no un bind
        raise ErrorDeDominio("El router-id no puede ser 0.0.0.0.")
    _sin_repetidos(c.pasivas, "La interfaz pasiva {} está repetida.")

    redes = [(r, parsear_interfaz(r.red).network) for r in c.redes]
    _sin_solapamientos([(str(red), red) for _, red in redes])

    advertencias: list[str] = []
    areas = sorted({r.area for r in c.redes})
    if len(areas) > 1:
        advertencias.append(
            f"Usas varias áreas ({', '.join(map(str, areas))}): el router queda como ABR. "
            "OSPF de área única usa solo el área 0."
        )
    elif areas != [0]:
        advertencias.append("En OSPF de área única se usa el área 0 (backbone).")
    if c.ancho_banda_referencia:
        advertencias.append(
            "Configura el mismo 'auto-cost reference-bandwidth' en todos los routers OSPF, "
            "o las métricas no serán coherentes."
        )

    return renderizar(
        "ospf.j2",
        advertencias,
        hostname=c.hostname,
        proceso=c.proceso,
        router_id=router_id,
        ancho_banda_referencia=c.ancho_banda_referencia,
        ruta_por_defecto=c.ruta_por_defecto,
        pasivas=c.pasivas,
        redes=[{"red": red.network_address, "wildcard": red.hostmask, "area": r.area} for r, red in redes],
    )
