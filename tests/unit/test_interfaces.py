import pytest

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.interfaces import normalizar_interfaz, normalizar_subinterfaz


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


@pytest.mark.parametrize("entrada", ["", "x0/1", "g0/1\nreload", "g0/1.10", "gi", "g0//1", "g\u0660/\u0661"])
def test_rechaza_nombres_invalidos(entrada: str) -> None:
    with pytest.raises(ErrorDeDominio):
        normalizar_interfaz(entrada)


@pytest.mark.parametrize(
    ("entrada", "esperado"),
    [
        ("g0/0/0.10", "GigabitEthernet0/0/0.10"),
        ("Gi0/1.4094", "GigabitEthernet0/1.4094"),
        ("fa0/0", "FastEthernet0/0"),
        (" s0/1/0 ", "Serial0/1/0"),
    ],
)
def test_subinterfaz_acepta_la_fisica_con_o_sin_numero(entrada: str, esperado: str) -> None:
    assert normalizar_subinterfaz(entrada) == esperado


@pytest.mark.parametrize(
    "entrada",
    [
        "g0/0/0.",
        "g0/0/0.0",
        "g0/0/0.10.1",
        "g0/0/0.4294967296",
        "x0/1.10",
        "g0/1.10\nreload",
        "g0/0/0.1\u0663",
    ],
)
def test_subinterfaz_rechaza_lo_que_no_es(entrada: str) -> None:
    with pytest.raises(ErrorDeDominio):
        normalizar_subinterfaz(entrada)
