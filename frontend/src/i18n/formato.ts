/** 6 -> '⁶', para escribir potencias. */
export function superindice(n: number): string {
  return String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])
}
