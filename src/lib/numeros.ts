import type { Locale } from 'date-fns';

/** "1.3" / "1,3" según el idioma. */
export function formatearFactor(factor: number, locale: Locale): string {
  return new Intl.NumberFormat(locale.code, { maximumFractionDigits: 2 }).format(factor);
}

/** Número con un decimal como máximo: "4,5" / "4.5". */
export function formatearDecimal(valor: number, locale: Locale): string {
  return new Intl.NumberFormat(locale.code, { maximumFractionDigits: 1 }).format(valor);
}

/** Tamaño de archivo legible: "820 KB", "1,4 MB". */
export function formatearTamano(bytes: number, locale: Locale): string {
  const [valor, unidad] =
    bytes < 1024 * 1024 ? [Math.max(1, Math.round(bytes / 1024)), 'kilobyte'] : [bytes / (1024 * 1024), 'megabyte'];
  return new Intl.NumberFormat(locale.code, { style: 'unit', unit: unidad, maximumFractionDigits: 1 }).format(valor);
}

/**
 * Monto en centavos como dinero: "$1,500.50" / "1500,50 $". Sin centavos si es exacto ("$1,500").
 * `redondo` quita siempre los centavos (cifras grandes en poco espacio); `signo` antepone + o −.
 * El símbolo corto ("$") es ambiguo entre monedas: con varias en pantalla se muestra el código.
 */
export function formatearDinero(
  centavos: number,
  moneda: string,
  locale: Locale,
  { redondo = false, signo = false, conCodigo = false } = {},
): string {
  const exacto = centavos % 100 === 0;
  const texto = new Intl.NumberFormat(locale.code, {
    style: 'currency',
    currency: moneda,
    currencyDisplay: 'narrowSymbol',
    ...((redondo || exacto) && { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
    ...(signo && { signDisplay: 'exceptZero' }),
  }).format((redondo ? Math.round(centavos / 100) * 100 : centavos) / 100);
  return conCodigo ? `${texto} ${moneda}` : texto;
}

/** Separador decimal del idioma ("." / ","), para mostrar montos editables. */
export function separadorDecimal(locale: Locale): string {
  return new Intl.NumberFormat(locale.code).formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? '.';
}
