/** Colores de las subredes. Todos admiten texto blanco con contraste AA (4.5:1 o más). */
const PALETA = ['#1d4ed8', '#b45309', '#15803d', '#b91c1c', '#7e22ce', '#0e7490', '#be185d', '#4d7c0f']

export function colorDeSubred(indice: number): string {
  return PALETA[indice % PALETA.length]
}
