"""Rechaza cuerpos demasiado grandes antes de que la aplicación los procese."""

from starlette.types import ASGIApp, Message, Receive, Scope, Send


class LimiteDeCuerpo:
    """Lee el cuerpo hasta el máximo; si lo supera responde 413, si no se lo entrega intacto a la app.

    Cubre también los cuerpos sin Content-Length (transfer-encoding: chunked).
    """

    def __init__(self, app: ASGIApp, maximo_bytes: int) -> None:
        self.app = app
        self.maximo = maximo_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        declarado = dict(scope["headers"]).get(b"content-length", b"")
        if declarado.isdigit() and int(declarado) > self.maximo:
            await self._rechazar(send)
            return

        partes: list[bytes] = []
        leidos = 0
        while True:
            mensaje = await receive()
            if mensaje["type"] != "http.request":  # el cliente se desconectó
                return
            partes.append(mensaje.get("body", b""))
            leidos += len(partes[-1])
            if leidos > self.maximo:
                await self._rechazar(send)
                return
            if not mensaje.get("more_body", False):
                break

        entregado = False

        async def reenviar() -> Message:
            nonlocal entregado
            if entregado:
                return await receive()
            entregado = True
            return {"type": "http.request", "body": b"".join(partes), "more_body": False}

        await self.app(scope, reenviar, send)

    async def _rechazar(self, send: Send) -> None:
        cuerpo = b'{"title":"Cuerpo demasiado grande","status":413}'
        await send(
            {
                "type": "http.response.start",
                "status": 413,
                "headers": [
                    (b"content-type", b"application/problem+json"),
                    (b"content-length", str(len(cuerpo)).encode()),
                ],
            }
        )
        await send({"type": "http.response.body", "body": cuerpo})
