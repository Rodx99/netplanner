"""Cálculo de subredes IPv4."""

from dataclasses import dataclass
from ipaddress import AddressValueError, IPv4Address, IPv4Interface, IPv4Network, NetmaskValueError

from netplanner.dominio.errores import EntradaInvalida

_REDES_PRIVADAS = (IPv4Network("10.0.0.0/8"), IPv4Network("172.16.0.0/12"), IPv4Network("192.168.0.0/16"))


@dataclass(frozen=True)
class InfoSubred:
    direccion: str
    red: str
    broadcast: str
    mascara: str
    wildcard: str
    prefijo: int
    primer_host: str
    ultimo_host: str
    hosts_utiles: int
    total_direcciones: int
    clase: str
    privada: bool


def parsear_interfaz(cidr: str) -> IPv4Interface:
    """Lee 'a.b.c.d/n' o 'a.b.c.d/máscara'. Exige el prefijo para no adivinar la máscara."""
    texto = cidr.strip()
    if "/" not in texto:
        raise EntradaInvalida(f"'{cidr}' necesita prefijo o máscara, por ejemplo 192.168.1.0/24.")
    try:
        return IPv4Interface(texto)
    except (AddressValueError, NetmaskValueError, ValueError) as e:
        raise EntradaInvalida(f"'{cidr}' no es una dirección IPv4 con prefijo válida.") from e


def parsear_red(cidr: str) -> IPv4Network:
    return parsear_interfaz(cidr).network


def parsear_direccion(texto: str) -> IPv4Address:
    try:
        return IPv4Address(texto.strip())
    except (AddressValueError, ValueError) as e:
        raise EntradaInvalida(f"'{texto}' no es una dirección IPv4 válida.") from e


def rango_de_hosts(red: IPv4Network) -> tuple[IPv4Address, IPv4Address, int]:
    """Primer host, último host y cantidad. /31 usa ambas direcciones (RFC 3021) y /32 la única."""
    if red.prefixlen >= 31:
        return red.network_address, red.broadcast_address, red.num_addresses
    return red.network_address + 1, red.broadcast_address - 1, red.num_addresses - 2


def clase(direccion: IPv4Address) -> str:
    primer_octeto = int(direccion) >> 24
    for limite, letra in ((128, "A"), (192, "B"), (224, "C"), (240, "D")):
        if primer_octeto < limite:
            return letra
    return "E"


def analizar_subred(cidr: str) -> InfoSubred:
    interfaz = parsear_interfaz(cidr)
    red = interfaz.network
    primero, ultimo, hosts = rango_de_hosts(red)
    return InfoSubred(
        direccion=str(interfaz.ip),
        red=str(red.network_address),
        broadcast=str(red.broadcast_address),
        mascara=str(red.netmask),
        wildcard=str(red.hostmask),
        prefijo=red.prefixlen,
        primer_host=str(primero),
        ultimo_host=str(ultimo),
        hosts_utiles=hosts,
        total_direcciones=red.num_addresses,
        clase=clase(interfaz.ip),
        privada=any(red.subnet_of(p) for p in _REDES_PRIVADAS),
    )
