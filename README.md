# NetPlanner

API de diseño de redes basada en el temario CCNA. Calcula subredes IPv4 e IPv6, arma planes VLSM, detecta
redes solapadas y genera configuraciones Cisco IOS (VLAN, router-on-a-stick, DHCP, OSPF y ACL) listas para
pegar en la consola, con advertencias de diseño.

![Documentación Swagger](docs/swagger.png)

## Tecnologías

Python 3.14 · FastAPI · Pydantic 2 · Jinja2 · pytest · Ruff · mypy (modo estricto) · uv · Docker Compose

## Arquitectura

```mermaid
graph LR
  Api[api<br/>rutas, errores, límite de cuerpo] --> Ios[ios<br/>modelos, generadores, plantillas Jinja2]
  Api --> Dom[dominio<br/>IPv4, VLSM, IPv6, solapamientos, interfaces]
  Ios --> Dom
```

- **dominio:** cálculos puros sobre el módulo `ipaddress` de Python, sin dependencias de FastAPI.
- **ios:** valida la coherencia de cada configuración y la genera con plantillas Jinja2.
- **api:** expone todo por HTTP y traduce los errores a `application/problem+json`.

La API no guarda estado: no usa base de datos ni sesiones, cada petición se resuelve en memoria.

## Requisitos

- Docker con Docker Compose.
- Para desarrollar y correr las pruebas: [uv](https://docs.astral.sh/uv/) (instala Python 3.14 si falta).

## Instalación

```bash
docker compose up -d --build
```

Abre <http://localhost:8000/docs>. Cada endpoint trae un ejemplo listo para probar con **Try it out**.

Sin Docker:

```bash
uv sync
uv run uvicorn netplanner.main:app --reload
```

## Variables de entorno

Copia `.env.example` a `.env` si necesitas cambiarlas.

| Variable | Por defecto | Uso |
|---|---|---|
| `CORS_ORIGINS` | vacío | Orígenes permitidos, separados por coma. Solo hace falta con un frontend aparte. |

## Endpoints

| Método | Endpoint | Descripción |
|---|---|---|
| GET | `/api/v1/subnet?cidr=192.168.1.0/26` | Red, broadcast, máscara, wildcard, rango de hosts, clase y si es privada |
| POST | `/api/v1/vlsm` | Plan VLSM a partir de una red y una lista de requerimientos de hosts |
| POST | `/api/v1/ipv6/subnet` | Subdivide un prefijo IPv6 (lista hasta 1024 subredes) |
| POST | `/api/v1/validate/overlap` | Pares de redes que se solapan y cuál contiene a cuál |
| POST | `/api/v1/config/vlan` | VLAN, puertos de acceso y troncales |
| POST | `/api/v1/config/router-on-a-stick` | Subinterfaces 802.1Q para enrutamiento entre VLAN |
| POST | `/api/v1/config/dhcp` | Pools DHCPv4 con direcciones excluidas |
| POST | `/api/v1/config/ospf` | OSPFv2 de área única con wildcard e interfaces pasivas |
| POST | `/api/v1/config/acl` | ACL estándar o extendida, nombrada o numerada, y su aplicación |
| GET | `/health` | Estado de la API |

Los endpoints de configuración responden `{"configuracion": "...", "advertencias": [...]}`. Con
`?formato=texto` devuelven solo la configuración en `text/plain`:

```console
$ curl -X POST "localhost:8000/api/v1/config/ospf?formato=texto" -H "Content-Type: application/json" \
    -d '{"router_id": "1.1.1.1", "redes": [{"red": "192.168.10.0/24"}, {"red": "10.0.0.0/30"}]}'
! Generado por NetPlanner
configure terminal
router ospf 1
 router-id 1.1.1.1
 network 192.168.10.0 0.0.0.255 area 0
 network 10.0.0.0 0.0.0.3 area 0
exit
end
```

La colección de [Bruno](https://www.usebruno.com/) en `docs/bruno` tiene una petición por endpoint.

## Pruebas

```bash
uv run pytest --cov      # 119 pruebas, cobertura mínima exigida: 90 %
uv run ruff check src tests
uv run mypy src tests
```

- **Unitarias:** cálculos de subredes, VLSM, IPv6, solapamientos, nombres de interfaz y cada generador IOS,
  incluidas sus validaciones y advertencias.
- **API:** códigos de respuesta, formato de errores, salida en texto, límite de tamaño del cuerpo y que
  cada ejemplo de la documentación funcione.

## Decisiones técnicas

- **VLSM de mayor a menor:** al asignar primero las subredes grandes, cada bloque empieza alineado a su
  tamaño y no quedan huecos. Con empate se respeta el orden de entrada. El plan informa el espacio libre
  como bloques CIDR reutilizables.
- **Prefijos /31 y /32:** se reportan con sus 2 y 1 direcciones utilizables (RFC 3021), pero el VLSM
  usa /30 como mínimo, como en CCNA.
- **Validación antes de generar:** VLAN reservadas (1, 1002-1005), VLAN no definidas en troncales o
  puertos, interfaces repetidas, gateways que son dirección de red o broadcast, redes solapadas entre
  subinterfaces o pools, números de ACL fuera de rango y redes con bits de host en una ACL.
- **Sin inyección de comandos:** todo texto que llega a la configuración (nombres, descripciones,
  dominios) pasa por un patrón estricto, porque un salto de línea en un nombre colaría comandos en lo que
  se pegará en el equipo. Después de generar se comprueba que no haya caracteres de control.
- **Interfaces:** se aceptan abreviaturas (`g0/0/1`, `fa0/1`, `s0/1/0`) y se escriben con el nombre
  completo.
- **Advertencias de diseño:** VLAN nativa 1, reglas de ACL que nunca se evalúan porque una anterior ya
  cubre ese tráfico, ACL que solo tiene deny, pools sin DNS, varias áreas OSPF y ubicación recomendada de
  cada tipo de ACL.
- **Errores:** los datos mal formados responden 400 y los imposibles de cumplir 422, ambos como
  `application/problem+json`. Los campos desconocidos se rechazan para no ignorar errores de tipeo.
- **Límites:** cuerpo de 256 KB como máximo (también sin `Content-Length`) y tope en cada lista, para que
  ninguna petición dispare un cálculo desproporcionado.
- **Contenedor:** usuario sin privilegios, sistema de archivos de solo lectura, sin capacidades extra y
  puerto publicado solo en `127.0.0.1`.

## Próximos pasos

- Frontend en React para visualizar el plan VLSM.
- Validar las configuraciones generadas en Packet Tracer o con un parser de IOS en las pruebas.
- Más generadores: rutas estáticas, seguridad de puertos y SLAAC/DHCPv6.
- Integración continua con GitHub Actions.

## Licencia

[MIT](LICENSE)
