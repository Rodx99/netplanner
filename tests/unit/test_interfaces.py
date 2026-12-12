import pytest

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.interfaces import normalizar_interfaz


@pytest.mark.parametrize(
    ("entrada", "esperado"),
    [
        ("g0/0/1", "GigabitEthernet0/0/1"),
        ("Gi0/1", "GigabitEthernet0/1"),
        ("fa0/24", "FastEthernet0/24"),
        ("FastEthernet 0/1", "FastEthernet0/1"),
        ("s0/1/0", "Serial0/1/0"),
        ("po1", "Port-channel1"),
        ("lo0", "Loopback0"),
        ("vlan99", "Vlan99"),
        ("te1/0/1", "TenGigabitEthernet1/0/1"),
    ],
)
def test_normaliza_abreviaturas(entrada: str, esperado: str) -> None:
    assert normalizar_interfaz(entrada) == esperado


@pytest.mark.parametrize("entrada", ["", "x0/1", "g0/1\nreload", "g0/1.10", "gi", "g0//1"])
def test_rechaza_nombres_invalidos(entrada: str) -> None:
    with pytest.raises(ErrorDeDominio):
        normalizar_interfaz(entrada)
