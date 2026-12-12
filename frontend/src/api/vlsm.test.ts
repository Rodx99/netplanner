import { afterEach, describe, expect, it, vi } from 'vitest'
import { calcularVlsm, describirCampo, ErrorDeApi } from './vlsm'

const peticion = { red: '10.0.0.0/24', requerimientos: [{ nombre: 'A', hosts: 10 }] }

afterEach(() => vi.unstubAllGlobals())

describe('describirCampo', () => {
  it('traduce las rutas de los errores a nombres legibles', () => {
    expect(describirCampo('red')).toBe('Red')
    expect(describirCampo('requerimientos')).toBe('Subredes')
    expect(describirCampo('requerimientos.0.nombre')).toBe('Subred 1 · Nombre')
    expect(describirCampo('requerimientos.4.otro')).toBe('Subred 5 · otro')
    expect(describirCampo('cuerpo')).toBe('cuerpo')
  })
})

describe('calcularVlsm', () => {
  it('usa un mensaje genérico si el error no trae JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Bad Gateway</html>', { status: 502 })))

    const error = await calcularVlsm(peticion).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ErrorDeApi)
    expect((error as ErrorDeApi).message).toBe('La API respondió 502.')
    expect((error as ErrorDeApi).detalles).toEqual([])
  })

  it('deja pasar la cancelación sin convertirla en error de conexión', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('cancelada', 'AbortError')))

    await expect(calcularVlsm(peticion)).rejects.toHaveProperty('name', 'AbortError')
  })
})
