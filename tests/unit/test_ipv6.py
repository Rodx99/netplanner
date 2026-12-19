import pytest

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.ipv6 import subdividir_ipv6


def test_divide_un_48_en_64_y_cuenta_el_total() -> None:
    plan = subdividir_ipv6("2001:db8:acad::/48", 64, cantidad=3)

    assert plan.prefijo == "2001:db8:acad::/48"
    assert plan.total_subredes == 65536
    assert plan.subredes == ["2001:db8:acad::/64", "2001:db8:acad:1::/64", "2001:db8:acad:2::/64"]
    assert plan.tipo == "documentación"


def test_sin_cantidad_devuelve_hasta_el_limite() -> None:
    plan = subdividir_ipv6("2001:db8::/56", 64)

    assert len(plan.subredes) == 256
    assert plan.truncado is False


def test_avisa_cuando_recorta_la_lista() -> None:
    plan = subdividir_ipv6("2001:db8::/32", 64, cantidad=10)

    assert len(plan.subredes) == 10
    assert plan.truncado is True


@pytest.mark.parametrize(
    ("prefijo", "tipo"),
    [("fd00:1::/48", "ULA (privada)"), ("fe80::/48", "enlace local"), ("2800:cd0::/32", "unicast global")],
)
def test_identifica_el_tipo(prefijo: str, tipo: str) -> None:
    assert subdividir_ipv6(prefijo, 64, cantidad=1).tipo == tipo


def test_normaliza_bits_de_host() -> None:
    assert subdividir_ipv6("2001:db8:acad:5::1/48", 64, 1).prefijo == "2001:db8:acad::/48"


@pytest.mark.parametrize(
    ("prefijo", "nuevo"),
    [
        ("2001:db8::/64", 48),
        ("2001:db8::/64", 129),
        ("192.168.1.0/24", 26),
        ("zzz/48", 64),
        ("2001:db8::", 64),
    ],
)
def test_rechaza_entradas_invalidas(prefijo: str, nuevo: int) -> None:
    with pytest.raises(ErrorDeDominio):
        subdividir_ipv6(prefijo, nuevo, cantidad=1)


@pytest.mark.parametrize("prefijo", ["fe80::%eth0/64", "fe80::%1/64"])
def test_rechaza_prefijos_con_zona(prefijo: str) -> None:
    with pytest.raises(ErrorDeDominio):
        subdividir_ipv6(prefijo, 65)


def test_las_ipv4_mapeadas_se_escriben_como_en_la_pagina() -> None:
    """La página copia el ipaddress de Python 3.13 en adelante: por eso el proyecto pide 3.14."""
    plan = subdividir_ipv6("::ffff:0:0/96", 120, cantidad=2)

    assert plan.prefijo == "::ffff:0.0.0.0/96"
    assert plan.subredes == ["::ffff:0.0.0.0/120", "::ffff:0.0.1.0/120"]
