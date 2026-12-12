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
_PATRON = re.compile(r"([A-Za-z-]+) ?(\d{1,4}(?:/\d{1,4}){0,2})")

FISICAS = frozenset({"GigabitEthernet", "FastEthernet", "TenGigabitEthernet", "Ethernet", "Port-channel"})


def normalizar_interfaz(texto: str) -> str:
    coincidencia = _PATRON.fullmatch(texto.strip())
    tipo = _TIPOS.get(coincidencia.group(1).lower()) if coincidencia else None
    if coincidencia is None or tipo is None:
        raise EntradaInvalida(f"'{texto}' no es un nombre de interfaz Cisco válido (por ejemplo g0/0/1).")
    return tipo + coincidencia.group(2)


def tipo_de_interfaz(nombre: str) -> str:
    return nombre.rstrip("0123456789/")
