import pytest

from netplanner.dominio.errores import ErrorDeDominio
from netplanner.dominio.ipv4 import analizar_subred


def test_subred_26_devuelve_rango_mascara_y_wildcard() -> None:
    info = analizar_subred("192.168.1.0/26")

    assert info.red == "192.168.1.0"
    assert info.broadcast == "192.168.1.63"
    assert info.mascara == "255.255.255.192"
    assert info.wildcard == "0.0.0.63"
    assert info.prefijo == 26
    assert info.primer_host == "192.168.1.1"
    assert info.ultimo_host == "192.168.1.62"
    assert info.hosts_utiles == 62
    assert info.total_direcciones == 64
    assert info.clase == "C"
    assert info.privada is True


def test_acepta_una_direccion_de_host_y_calcula_su_red() -> None:
    info = analizar_subred("10.20.30.40/12")

    assert info.direccion == "10.20.30.40"
    assert info.red == "10.16.0.0"
    assert info.broadcast == "10.31.255.255"
    assert info.clase == "A"


def test_acepta_mascara_decimal() -> None:
    assert analizar_subred("172.16.5.0/255.255.255.0").prefijo == 24


@pytest.mark.parametrize(
    ("cidr", "hosts", "primero", "ultimo"),
    [
        ("10.0.0.0/30", 2, "10.0.0.1", "10.0.0.2"),
        ("10.0.0.0/31", 2, "10.0.0.0", "10.0.0.1"),  # enlace punto a punto (RFC 3021)
        ("10.0.0.7/32", 1, "10.0.0.7", "10.0.0.7"),
    ],
)
def test_casos_borde_de_prefijos_largos(cidr: str, hosts: int, primero: str, ultimo: str) -> None:
    info = analizar_subred(cidr)

    assert (info.hosts_utiles, info.primer_host, info.ultimo_host) == (hosts, primero, ultimo)


@pytest.mark.parametrize(
    ("cidr", "clase", "privada"),
    [
        ("8.8.8.8/32", "A", False),
        ("150.0.0.0/16", "B", False),
        ("224.0.0.5/32", "D", False),
        ("240.0.0.1/32", "E", False),
        ("172.31.0.0/16", "B", True),
    ],
)
def test_clase_y_privada(cidr: str, clase: str, privada: bool) -> None:
    info = analizar_subred(cidr)

    assert (info.clase, info.privada) == (clase, privada)


@pytest.mark.parametrize(
    "cidr", ["", "192.168.1.0", "192.168.1.0/33", "300.1.1.1/24", "2001:db8::/64", "abc"]
)
def test_rechaza_entradas_invalidas(cidr: str) -> None:
    with pytest.raises(ErrorDeDominio):
        analizar_subred(cidr)
