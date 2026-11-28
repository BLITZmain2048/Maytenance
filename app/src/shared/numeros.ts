/** Coma o punto decimal, sin separadores de miles. Vacío no equivale a cero. */
export function parsearDecimal(texto: string): number | null {
  const v = texto.trim();
  if (!v) return null;
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(v))
    throw new Error('Usa coma o punto decimal, sin separadores de miles (ejemplo: 1234,5).');
  const n = Number(v.replace(',', '.'));
  if (!Number.isFinite(n)) throw new Error('Número fuera del rango admitido.');
  return n;
}
export const mostrarDecimal = (valor: number) => String(valor).replace('.', ',');
/** Conserva precisión de origen solo si representa exactamente el valor almacenado. */
export function formatearDecimal(valor: number, origen?: string): string {
  if (origen !== undefined) {
    try {
      if (parsearDecimal(origen) === valor) return origen.trim().replace('.', ',');
    } catch {
      /* datos históricos sin texto válido */
    }
  }
  return mostrarDecimal(valor);
}

/** Permite estados intermedios del editor; validar el texto al guardar. */
export function decimalEditable(texto: string): number | undefined {
  try {
    return parsearDecimal(texto) ?? undefined;
  } catch {
    return undefined;
  }
}
export function origenDecimalValido(valor: number | undefined, texto: unknown): boolean {
  if (texto === undefined) return true;
  if (typeof texto !== 'string' || texto.length > 100) return false;
  try {
    return (parsearDecimal(texto) ?? undefined) === valor;
  } catch {
    return false;
  }
}
