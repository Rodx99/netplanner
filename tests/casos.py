"""Ejercicios al azar y la configuración que esta API genera para cada uno.

Los usan la paridad (tests/paridad), que compara la página con la API, y la validación con Batfish
(tests/ios_batfish), que lee esa configuración como lo haría un equipo Cisco.
"""

from ipaddress import IPv4Address, IPv4Network
from random import Random
from typing import Any

from pydantic import ValidationError

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.vlsm import PlanVlsm, Requerimiento, SubredAsignada, planificar_vlsm
from netplanner.ios import generador as gen
from netplanner.ios import modelos as m
from netplanner.ios.render import ConfigGenerada

REDES_MALAS = ["10.0.0.0", "10.0.0/24", "10.0.0.0/33", "10.0.0.0/", "010.0.0.0/8", "10.0.0.0/255.0.255.0"]
INTERFACES = ["g0/0/0", "GigabitEthernet0/1", "gi1/0/1", "f0/24", "fastethernet 0/0", "te1/1/1", "po1", "e0"]
INTERFACES_MALAS = ["", "s0/0/0", "vlan1", "lo0", "x0/1", "g0/0/0.10", "constructor0"]
DNS = ["", "8.8.8.8", "10.0.0.5"]
DNS_MALOS = ["8.8.8", "256.1.1.1"]
PASIVAS = ["g0/0/0.10", "Gi0/0/0.20", "fa0/1.30", "g0/0/0.4094", "g0/1", "s0/1/0", " g0/0/0.40 "]
PASIVAS_MALAS = ["g0/0/0.0", "x0/1", "g0/0/0.", "g0/0/0.10.5", "g0/0/0.4294967296"]
ROUTER_IDS_MALOS = ["0.0.0.0", "1.1.1", "256.1.1.1", "01.1.1.1", "", "1.1.1.1.1"]
# Pocas redes, unas dentro de otras, para que haya reglas tapadas seguido.
DIRECCIONES_ACL = [
    "any",
    "ANY",
    " any ",
    "10.0.0.0/8",
    "10.1.0.0/16",
    "10.1.2.0/24",
    "10.1.2.3",
    "10.1.2.3/32",
    "0.0.0.0/0",
    "10.0.0.0/255.0.0.0",
    "10.1.0.0/0.0.255.255",
    "192.168.0.0/16",
    "192.168.10.0/24",
]
DIRECCIONES_ACL_MALAS = ["10.0.0", "10.0.0.0/33", "10.1.2.3/24", "", "10.0.0.0/255.0.255.0"]
NOMBRES_ACL = ["WEB", "Bloqueo_TI", "acl.1", "A"]
NOMBRES_ACL_MALOS = ["", "con espacio", "Ñandú", "-WEB", "x" * 33]
COMENTARIOS_ACL = ["Ventas al servidor web", "Bloquea TI", "Regla 1 (prueba)", "a"]
COMENTARIOS_ACL_MALOS = ["", "Ñandú", "tiene\nsalto", " empieza con espacio"]

# Líneas de una sesión de consola: un archivo de configuración no las tiene.
LINEAS_DE_CONSOLA = {"enable", "configure terminal", "end"}

Caso = dict[str, Any]
Configs = dict[str, list[ConfigGenerada]]


# ---------- Ejercicios al azar ----------


def _red(azar: Random) -> tuple[str, int]:
    """Una red escrita de cualquiera de las formas válidas, a veces con bits de host, y su tamaño."""
    direccion = IPv4Address(azar.getrandbits(32))
    red = IPv4Network((int(direccion), azar.randint(8, 30)), strict=False)
    mascara = azar.choice([red.prefixlen, red.prefixlen, red.netmask, red.hostmask, f"0{red.prefixlen}"])
    return f"{azar.choice([red.network_address, direccion])}/{mascara}", red.num_addresses


def _hosts(azar: Random, tope: int) -> int:
    """Cualquier cantidad que pueda entrar, con más peso en los enlaces y en las que llenan su bloque."""
    if azar.random() < 0.02:
        return azar.randint(2**31, 9_999_999_999)  # el formulario acepta hasta 10 cifras
    llena = (1 << azar.randint(2, max(2, tope.bit_length() - 1))) - 2
    return azar.choice([azar.randint(1, max(1, tope)), azar.randint(1, 3), llena, llena + 1])


def caso_al_azar(azar: Random) -> Caso:
    """Un ejercicio como los que escribe una persona, con datos malos de vez en cuando."""
    red, tamano = _red(azar)
    cantidad = azar.randint(1, 12)
    nombres = [f"{azar.choice(['Ventas', 'aula', 'Piso_', '1er.', 'R1-R'])}{i}" for i in range(cantidad)]
    pedidos = [{"nombre": n, "hosts": _hosts(azar, tamano // (2 * cantidad))} for n in nombres]
    vlans = {n: str(azar.randint(2, 4094)) for n in nombres if azar.random() < 0.2}

    if azar.random() < 0.04:
        red = azar.choice(REDES_MALAS)
    if azar.random() < 0.02:
        pedidos = []
    if pedidos and azar.random() < 0.04:
        azar.choice(pedidos)["hosts"] = 0
    if pedidos and azar.random() < 0.04:
        pedidos.append({"nombre": azar.choice(nombres).upper(), "hosts": 5})
    if azar.random() < 0.1:
        vlans[azar.choice(nombres)] = azar.choice(["0", "1", "10", "20", "1002", "1005", "4095"])

    return {
        "red": red,
        "requerimientos": pedidos,
        "opciones": {
            "router": azar.choice(INTERFACES_MALAS if azar.random() < 0.05 else INTERFACES),
            "troncal": azar.choice(INTERFACES_MALAS if azar.random() < 0.05 else INTERFACES),
            "dns": azar.choice(DNS_MALOS if azar.random() < 0.05 else DNS),
            "vlans": vlans,
            "dot1q": azar.random() < 0.5,
        },
    }


def ospf_al_azar(azar: Random) -> Caso:
    """Un OSPF como el que arma la página desde un plan, con datos malos de vez en cuando."""
    while True:
        try:
            subredes = plan_del_caso(caso_al_azar(azar)).subredes
            break
        except ErrorDeDominio:
            continue
    redes: list[dict[str, Any]] = [
        {"red": f"{azar.choice([s.red, s.primer_host])}/{s.prefijo}", "area": 0} for s in subredes
    ]
    if azar.random() < 0.15:
        for r in redes:
            r["area"] = azar.choice([0, 1, 2])
    if azar.random() < 0.05:
        redes.append(dict(azar.choice(redes)))
    pasivas = azar.sample(PASIVAS, azar.randint(0, 4))
    if azar.random() < 0.05:
        pasivas.append(azar.choice(PASIVAS_MALAS))
    if pasivas and azar.random() < 0.05:
        pasivas.append(pasivas[0].upper())
    router_id = str(IPv4Address(azar.getrandbits(32)))
    if azar.random() < 0.08:
        router_id = azar.choice(ROUTER_IDS_MALOS)
    return {
        "tipo": "ospf",
        "ospf": {
            "proceso": azar.choice([0, 65536]) if azar.random() < 0.05 else azar.randint(1, 65535),
            "routerId": f" {router_id} " if azar.random() < 0.1 else router_id,
            "redes": redes,
            "pasivas": pasivas,
            "anchoBandaReferencia": None if azar.random() < 0.7 else azar.randint(1, 100_000),
            "rutaPorDefecto": azar.random() < 0.5,
        },
    }


def _direccion_acl(azar: Random) -> str:
    return azar.choice(DIRECCIONES_ACL_MALAS if azar.random() < 0.015 else DIRECCIONES_ACL)


def _regla_acl(azar: Random, tipo: str) -> dict[str, Any]:
    """Una regla con sus campos coherentes casi siempre, y a veces con uno que no corresponde."""
    regla: dict[str, Any] = {
        "accion": azar.choice(["permit", "deny"]),
        "protocolo": None,
        "origen": _direccion_acl(azar),
        "destino": None,
        "puerto": None,
        "puertoHasta": None,
        "comentario": None,
    }
    if tipo == "extendida" or azar.random() < 0.01:
        regla["protocolo"] = azar.choice([None, "ip", "tcp", "udp", "icmp"])
        regla["destino"] = None if azar.random() < 0.04 else _direccion_acl(azar)
        if (regla["protocolo"] in ("tcp", "udp") and azar.random() < 0.6) or azar.random() < 0.03:
            regla["puerto"] = azar.choice([20, 22, 53, 80, 443])
            if azar.random() < 0.3:
                regla["puertoHasta"] = regla["puerto"] + azar.randint(-5, 100)
        elif azar.random() < 0.02:
            regla["puertoHasta"] = 80
    if azar.random() < 0.3:
        regla["comentario"] = azar.choice(COMENTARIOS_ACL_MALOS if azar.random() < 0.1 else COMENTARIOS_ACL)
    return regla


def acl_al_azar(azar: Random) -> Caso:
    """Una ACL como la que arma la página, con datos que no corresponden de vez en cuando."""
    tipo = azar.choice(["estandar", "extendida"])
    validos = {"estandar": [(1, 99), (1300, 1999)], "extendida": [(100, 199), (2000, 2699)]}[tipo]
    nombre = azar.choice(NOMBRES_ACL) if azar.random() < 0.5 else str(azar.randint(*azar.choice(validos)))
    if azar.random() < 0.1:
        nombre = str(azar.choice([1, 99, 100, 199, 1300, 1999, 2000, 2699, 2700, azar.randint(1, 3000)]))
    if azar.random() < 0.04:
        nombre = azar.choice(NOMBRES_ACL_MALOS)
    reglas = [_regla_acl(azar, tipo) for _ in range(0 if azar.random() < 0.02 else azar.randint(1, 6))]
    aplicar = None
    if azar.random() < 0.5:
        interfaz = azar.choice(PASIVAS_MALAS if azar.random() < 0.05 else PASIVAS)
        aplicar = {"interfaz": interfaz, "direccion": azar.choice(["in", "out"])}
    return {"tipo": "acl", "acl": {"tipo": tipo, "nombre": nombre, "reglas": reglas, "aplicar": aplicar}}


# ---------- La configuración de esta API ----------


def plan_del_caso(caso: Caso) -> PlanVlsm:
    """El plan VLSM del ejercicio; lanza ErrorDeDominio si no se puede resolver."""
    pedidos = [Requerimiento(r["nombre"], r["hosts"]) for r in caso["requerimientos"]]
    return planificar_vlsm(caso["red"], pedidos)


def subredes_con_vlan(plan: PlanVlsm) -> list[SubredAsignada]:
    """Las subredes que llevan VLAN: los enlaces entre routers (hasta 2 hosts) no."""
    return [s for s in plan.subredes if s.hosts_solicitados > 2]


def generar_configs(redes: list[SubredAsignada], opciones: dict[str, Any]) -> Configs | None:
    """Lo que la API genera para el router (router-on-a-stick y DHCP) y el switch; None si lo rechaza."""
    ids = [int(opciones["vlans"].get(s.nombre, (i + 1) * 10)) for i, s in enumerate(redes)]
    dns = [opciones["dns"]] if opciones["dns"] else []
    try:
        switch = gen.generar_vlan(
            m.ConfigVlan.model_validate(
                {
                    "vlans": [{"id": i, "nombre": s.nombre} for i, s in zip(ids, redes, strict=True)],
                    "troncales": [
                        {"interfaz": opciones["troncal"], "encapsulacion_dot1q": opciones["dot1q"]}
                    ],
                }
            )
        )
        router = gen.generar_router_on_a_stick(
            m.ConfigRouterOnAStick.model_validate(
                {
                    "interfaz": opciones["router"],
                    "subinterfaces": [
                        {"vlan": i, "gateway": f"{s.primer_host}/{s.prefijo}", "descripcion": s.nombre}
                        for i, s in zip(ids, redes, strict=True)
                    ],
                }
            )
        )
        dhcp = gen.generar_dhcp(
            m.ConfigDhcp.model_validate(
                {
                    "pools": [
                        {
                            "nombre": s.nombre,
                            "red": f"{s.red}/{s.prefijo}",
                            "gateway": s.primer_host,
                            "dns": dns,
                        }
                        for s in redes
                    ]
                }
            )
        )
    except (ErrorDeDominio, ValidationError):
        return None
    return {"router": [router, dhcp], "switch": [switch]}


def generar_ospf_del_caso(caso: Caso) -> ConfigGenerada | None:
    """El OSPF que genera la API para el caso; None si lo rechaza."""
    o = caso["ospf"]
    try:
        return gen.generar_ospf(
            m.ConfigOspf.model_validate(
                {
                    "proceso": o["proceso"],
                    "router_id": o["routerId"],
                    "redes": o["redes"],
                    "pasivas": o["pasivas"],
                    "ancho_banda_referencia": o["anchoBandaReferencia"],
                    "ruta_por_defecto": o["rutaPorDefecto"],
                }
            )
        )
    except (ErrorDeDominio, ValidationError):
        return None


def generar_acl_del_caso(caso: Caso) -> ConfigGenerada | None:
    """La ACL que genera la API para el caso; None si la rechaza."""
    a = caso["acl"]
    reglas = [
        {
            "accion": r["accion"],
            "protocolo": r["protocolo"],
            "origen": r["origen"],
            "destino": r["destino"],
            "puerto": r["puerto"],
            "puerto_hasta": r["puertoHasta"],
            "comentario": r["comentario"],
        }
        for r in a["reglas"]
    ]
    try:
        return gen.generar_acl(
            m.ConfigAcl.model_validate(
                {"tipo": a["tipo"], "nombre": a["nombre"], "reglas": reglas, "aplicar": a["aplicar"]}
            )
        )
    except (ErrorDeDominio, ValidationError):
        return None


def archivo_de_configuracion(configs: list[ConfigGenerada], hostname: str | None = None) -> str:
    """Las configuraciones como un archivo del equipo: sin las líneas de consola y con hostname si se da."""
    cabecera = [f"hostname {hostname}"] if hostname else []
    cuerpo = [
        linea for c in configs for linea in c.configuracion.splitlines() if linea not in LINEAS_DE_CONSOLA
    ]
    return "\n".join([*cabecera, *cuerpo, ""])


def configs_de_un_caso(caso: Caso, prefijo: str = "") -> dict[str, str]:
    """Los archivos R1.cfg y S1.cfg del ejercicio; vacío si no se resuelve o la API lo rechaza.

    Con prefijo, el nombre de cada equipo lo lleva delante (por ejemplo, C07-R1), para juntar varios
    ejercicios en una misma red sin nombres repetidos.
    """
    try:
        redes = subredes_con_vlan(plan_del_caso(caso))
    except ErrorDeDominio:
        return {}
    configs = generar_configs(redes, caso["opciones"]) if redes else None
    if configs is None:
        return {}
    equipos = {f"{prefijo}R1": configs["router"], f"{prefijo}S1": configs["switch"]}
    return {f"{nombre}.cfg": archivo_de_configuracion(c, nombre) for nombre, c in equipos.items()}
