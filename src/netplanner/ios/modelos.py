"""Datos de entrada de cada generador.

Todo texto que termina dentro de la configuración se limita con un patrón estricto: un salto de línea
en un nombre permitiría colar comandos IOS en lo que el usuario pegará en su equipo.
"""

from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from netplanner.dominio.interfaces import normalizar_interfaz, normalizar_subinterfaz

NombreIos = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,31}$")]
Descripcion = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9][A-Za-z0-9 _.,:()/+-]{0,79}$")]
Dominio = Annotated[str, StringConstraints(max_length=63, pattern=r"^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$")]
Direccion = Annotated[str, StringConstraints(max_length=50)]
Interfaz = Annotated[str, StringConstraints(max_length=40), AfterValidator(normalizar_interfaz)]
# Las LAN de router-on-a-stick son subinterfaces: ahí van passive-interface y las ACL.
InterfazOSubinterfaz = Annotated[
    str, StringConstraints(max_length=50), AfterValidator(normalizar_subinterfaz)
]
VlanId = Annotated[int, Field(ge=1, le=4094)]


class Modelo(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


# ---------- VLAN ----------


class Vlan(Modelo):
    id: VlanId
    nombre: NombreIos


class PuertoAcceso(Modelo):
    interfaz: Interfaz
    vlan: VlanId
    portfast: bool = True


class Troncal(Modelo):
    interfaz: Interfaz
    permitidas: list[VlanId] | None = Field(
        default=None, max_length=256, description="Vacío o ausente: todas las VLAN."
    )
    nativa: VlanId = 1
    encapsulacion_dot1q: bool = Field(
        default=False,
        description=(
            "Agrega 'switchport trunk encapsulation dot1q', que piden los switches con ISL (3560). "
            "Los que solo usan 802.1Q (2960, 2950) rechazan esa línea."
        ),
    )


class ConfigVlan(Modelo):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "hostname": "S1",
                    "vlans": [
                        {"id": 10, "nombre": "Ventas"},
                        {"id": 20, "nombre": "TI"},
                        {"id": 99, "nombre": "Nativa"},
                    ],
                    "acceso": [{"interfaz": "fa0/1", "vlan": 10}, {"interfaz": "fa0/2", "vlan": 20}],
                    "troncales": [
                        {
                            "interfaz": "g0/1",
                            "permitidas": [10, 20, 99],
                            "nativa": 99,
                            "encapsulacion_dot1q": True,
                        }
                    ],
                }
            ]
        }
    )

    hostname: NombreIos | None = None
    vlans: list[Vlan] = Field(min_length=1, max_length=256)
    acceso: list[PuertoAcceso] = Field(default=[], max_length=512)
    troncales: list[Troncal] = Field(default=[], max_length=64)


# ---------- Router-on-a-stick ----------


class Subinterfaz(Modelo):
    vlan: VlanId
    gateway: Direccion = Field(description="IP del router con prefijo, por ejemplo 192.168.10.1/24.")
    descripcion: Descripcion | None = None
    nativa: bool = False


class ConfigRouterOnAStick(Modelo):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "hostname": "R1",
                    "interfaz": "g0/0/1",
                    "subinterfaces": [
                        {"vlan": 10, "gateway": "192.168.10.1/24", "descripcion": "Ventas"},
                        {"vlan": 20, "gateway": "192.168.20.1/24", "descripcion": "TI"},
                        {"vlan": 99, "gateway": "192.168.99.1/24", "nativa": True},
                    ],
                }
            ]
        }
    )

    hostname: NombreIos | None = None
    interfaz: Interfaz
    subinterfaces: list[Subinterfaz] = Field(min_length=1, max_length=64)


# ---------- DHCP ----------


class RangoExcluido(Modelo):
    desde: Direccion
    hasta: Direccion | None = None


class PoolDhcp(Modelo):
    nombre: NombreIos
    red: Direccion = Field(description="Red del pool, por ejemplo 192.168.10.0/24.")
    gateway: Direccion
    dns: list[Direccion] = Field(default=[], max_length=4)
    dominio: Dominio | None = None
    excluidas: list[RangoExcluido] = Field(default=[], max_length=32)
    excluir_gateway: bool = True
    arrendamiento_dias: int | None = Field(default=None, ge=0, le=365)


class ConfigDhcp(Modelo):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "pools": [
                        {
                            "nombre": "VENTAS",
                            "red": "192.168.10.0/24",
                            "gateway": "192.168.10.1",
                            "dns": ["8.8.8.8"],
                            "excluidas": [{"desde": "192.168.10.2", "hasta": "192.168.10.10"}],
                            "arrendamiento_dias": 7,
                        }
                    ]
                }
            ]
        }
    )

    hostname: NombreIos | None = None
    pools: list[PoolDhcp] = Field(min_length=1, max_length=32)


# ---------- OSPF ----------


class RedOspf(Modelo):
    red: Direccion = Field(description="Red o IP de interfaz con prefijo; se anuncia la red completa.")
    area: int = Field(default=0, ge=0, le=4_294_967_295)


class ConfigOspf(Modelo):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "hostname": "R1",
                    "proceso": 10,
                    "router_id": "1.1.1.1",
                    "redes": [{"red": "192.168.10.0/24"}, {"red": "10.0.0.0/30"}],
                    "pasivas": ["g0/0/1"],
                    "ancho_banda_referencia": 1000,
                }
            ]
        }
    )

    hostname: NombreIos | None = None
    proceso: int = Field(default=1, ge=1, le=65535)
    router_id: Direccion
    redes: list[RedOspf] = Field(min_length=1, max_length=128)
    pasivas: list[InterfazOSubinterfaz] = Field(default=[], max_length=64)
    ancho_banda_referencia: int | None = Field(
        default=None, ge=1, le=4_294_967, description="En Mbps. Úsalo si hay enlaces de 1 Gbps o más."
    )
    ruta_por_defecto: bool = Field(default=False, description="Agrega default-information originate.")


# ---------- ACL ----------


class ReglaAcl(Modelo):
    accion: Literal["permit", "deny"]
    protocolo: Literal["ip", "tcp", "udp", "icmp"] | None = Field(
        default=None, description="Solo en extendidas; por defecto ip."
    )
    origen: Direccion = Field(description="'any', una IP (host) o una red con prefijo.")
    destino: Direccion | None = Field(default=None, description="Obligatorio en extendidas.")
    puerto: int | None = Field(default=None, ge=1, le=65535, description="Puerto de destino (tcp/udp).")
    puerto_hasta: int | None = Field(default=None, ge=1, le=65535, description="Fin del rango de puertos.")
    comentario: Descripcion | None = None


class AplicarAcl(Modelo):
    interfaz: InterfazOSubinterfaz
    direccion: Literal["in", "out"]


class ConfigAcl(Modelo):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "tipo": "extendida",
                    "nombre": "WEB",
                    "reglas": [
                        {
                            "accion": "permit",
                            "protocolo": "tcp",
                            "origen": "192.168.10.0/24",
                            "destino": "10.0.0.5",
                            "puerto": 80,
                            "comentario": "Ventas al servidor web",
                        },
                        {"accion": "deny", "protocolo": "ip", "origen": "any", "destino": "any"},
                    ],
                    "aplicar": {"interfaz": "g0/0/0", "direccion": "in"},
                }
            ]
        }
    )

    hostname: NombreIos | None = None
    tipo: Literal["estandar", "extendida"]
    nombre: NombreIos = Field(
        description="Nombre o número (estándar 1-99/1300-1999, extendida 100-199/2000-2699)."
    )
    reglas: list[ReglaAcl] = Field(min_length=1, max_length=200)
    aplicar: AplicarAcl | None = None
