class ErrorDeDominio(ValueError):
    """Datos bien formados pero imposibles de cumplir: no alcanza el espacio, VLAN reservada, etc."""


class EntradaInvalida(ErrorDeDominio):
    """El texto ni siquiera tiene la forma esperada: no es una IP, un prefijo o una interfaz."""
