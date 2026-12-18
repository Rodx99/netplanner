"""Nombres de interfaces Cisco: acepta abreviaturas y devuelve el nombre completo."""

import re

from netplanner.dominio.errores import EntradaInvalida

_TIPOS = {
    "gigabitethernet": "GigabitEthernet",
    "gi": "GigabitEthernet",
    "g": "GigabitEthernet",
    "fastethernet": "FastEthernet",
    "fa": "FastEthernet",
    "f": "FastEthernet",
    "tengigabitethernet": "TenGigabitEthernet",
    "te": "TenGigabitEthernet",
    "ethernet": "Ethernet",
    "eth": "Ethernet",
    "e": "Ethernet",
    "serial": "Serial",
    "se": "Serial",
    "s": "Serial",
    "port-channel": "Port-channel",
    "po": "Port-channel",
    "loopback": "Loopback",
    "lo": "Loopback",
    "vlan": "Vlan",
}
# re.ASCII: sin él, \d también acepta dígitos de otros alfabetos, que no pueden ir en la configuración.
_PATRON = re.compile(r"([A-Za-z-]+) ?(\d{1,4}(?:/\d{1,4}){0,2})", re.ASCII)

FISICAS = frozenset({"GigabitEthernet", "FastEthernet", "TenGigabitEthernet", "Ethernet", "Port-channel"})


def normalizar_interfaz(texto: str) -> str:
    coincidencia = _PATRON.fullmatch(texto.strip())
    tipo = _TIPOS.get(coincidencia.group(1).lower()) if coincidencia else None
    if coincidencia is None or tipo is None:
        raise EntradaInvalida(f"'{texto}' no es un nombre de interfaz Cisco válido (por ejemplo g0/0/1).")
    return tipo + coincidencia.group(2)


_NUMERO_DE_SUBINTERFAZ = re.compile(r"[1-9]\d{0,9}", re.ASCII)
_SUBINTERFAZ_MAXIMA = 4_294_967_295


def normalizar_subinterfaz(texto: str) -> str:
    """Una interfaz o una subinterfaz ('g0/0/0.10'), como las LAN de router-on-a-stick."""
    limpio = texto.strip()
    base, punto, numero = limpio.rpartition(".")
    if not punto:
        return normalizar_interfaz(limpio)
    if not _NUMERO_DE_SUBINTERFAZ.fullmatch(numero) or int(numero) > _SUBINTERFAZ_MAXIMA:
        raise EntradaInvalida(f"'{texto}' no es una subinterfaz Cisco válida (por ejemplo g0/0/0.10).")
    return f"{normalizar_interfaz(base)}.{numero}"


def tipo_de_interfaz(nombre: str) -> str:
    return nombre.rstrip("0123456789/")
