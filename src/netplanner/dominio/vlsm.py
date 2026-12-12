"""Plan VLSM: reparte una red entre requerimientos de hosts, de mayor a menor."""

from dataclasses import dataclass
from ipaddress import IPv4Network, collapse_addresses

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.ipv4 import parsear_red, rango_de_hosts

# Una subred de hosts necesita red y broadcast, así que el bloque mínimo es un /30.
_PREFIJO_MAXIMO = 30


@dataclass(frozen=True)
class Requerimiento:
    nombre: str
    hosts: int


@dataclass(frozen=True)
class SubredAsignada:
    nombre: str
    hosts_solicitados: int
    hosts_utiles: int
    red: str
    prefijo: int
    mascara: str
    primer_host: str
    ultimo_host: str
    broadcast: str


@dataclass(frozen=True)
class PlanVlsm:
    red: str
    subredes: list[SubredAsignada]
    direcciones_usadas: int
    direcciones_libres: int
    porcentaje_uso: float
    espacio_libre: list[str]


def prefijo_para(hosts: int) -> int:
    """Prefijo más largo cuyo bloque contiene los hosts más red y broadcast."""
    bits = max(2, (hosts + 1).bit_length())
    return 32 - bits


def planificar_vlsm(red_cidr: str, requerimientos: list[Requerimiento]) -> PlanVlsm:
    red = parsear_red(red_cidr)
    _validar(requerimientos)

    # sorted es estable: a igual cantidad de hosts se respeta el orden en que llegaron.
    ordenados = sorted(requerimientos, key=lambda r: r.hosts, reverse=True)
    prefijos = [prefijo_para(r.hosts) for r in ordenados]
    necesarias = sum(2 ** (32 - p) for p in prefijos)
    if any(p < red.prefixlen for p in prefijos) or necesarias > red.num_addresses:
        raise ErrorDeDominio(
            f"No alcanza: el plan necesita {necesarias} direcciones y {red} tiene {red.num_addresses}."
        )

    # Al asignar de mayor a menor cada bloque empieza alineado a su tamaño, sin huecos.
    subredes: list[SubredAsignada] = []
    usados: list[IPv4Network] = []
    inicio = int(red.network_address)
    for requerimiento, prefijo in zip(ordenados, prefijos, strict=True):
        bloque = IPv4Network((inicio, prefijo))
        primero, ultimo, utiles = rango_de_hosts(bloque)
        subredes.append(
            SubredAsignada(
                nombre=requerimiento.nombre,
                hosts_solicitados=requerimiento.hosts,
                hosts_utiles=utiles,
                red=str(bloque.network_address),
                prefijo=prefijo,
                mascara=str(bloque.netmask),
                primer_host=str(primero),
                ultimo_host=str(ultimo),
                broadcast=str(bloque.broadcast_address),
            )
        )
        usados.append(bloque)
        inicio += bloque.num_addresses

    return PlanVlsm(
        red=str(red),
        subredes=subredes,
        direcciones_usadas=necesarias,
        direcciones_libres=red.num_addresses - necesarias,
        porcentaje_uso=round(100 * necesarias / red.num_addresses, 2),
        espacio_libre=[str(b) for b in _espacio_libre(red, usados)],
    )


def _validar(requerimientos: list[Requerimiento]) -> None:
    if not requerimientos:
        raise ErrorDeDominio("Indica al menos un requerimiento de hosts.")
    vistos: set[str] = set()
    for r in requerimientos:
        if r.hosts < 1:
            raise ErrorDeDominio(f"'{r.nombre}' debe pedir al menos 1 host.")
        clave = r.nombre.casefold()
        if clave in vistos:
            raise ErrorDeDominio(f"El nombre '{r.nombre}' está repetido.")
        vistos.add(clave)


def _espacio_libre(red: IPv4Network, usados: list[IPv4Network]) -> list[IPv4Network]:
    libres = [red]
    for bloque in usados:
        siguiente: list[IPv4Network] = []
        for libre in libres:
            if bloque.subnet_of(libre):
                siguiente.extend(libre.address_exclude(bloque))
            else:
                siguiente.append(libre)
        libres = siguiente
    return sorted(collapse_addresses(libres))
