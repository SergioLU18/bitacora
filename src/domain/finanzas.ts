import type { Importe, Movimiento } from './types';

/** Monedas que se ofrecen al capturar (ISO 4217). La primera es la predeterminada. */
export const MONEDAS = ['MXN', 'USD', 'EUR', 'CAD', 'GBP', 'COP', 'ARS', 'CLP', 'PEN'] as const;
export const MONEDA_POR_DEFECTO = MONEDAS[0];

/** Tope de un monto, en centavos (10 billones): evita perder precisión con números enormes. */
export const MONTO_MAXIMO = 1_000_000_000_000_000;

export function esMonedaValida(moneda: string): boolean {
  return /^[A-Z]{3}$/.test(moneda);
}

/**
 * Lee un monto escrito a mano y lo devuelve en centavos, o `undefined` si no se entiende.
 * Acepta "1500", "1,500.50", "1.500,50", "1500,5" o "$ 1 500". Con un solo separador seguido de
 * exactamente tres cifras ("1,500" / "1.500") se toma como separador de miles.
 */
export function parsearMonto(texto: string): number | undefined {
  const limpio = texto.replace(/[\s$€£¥]|[A-Za-z]/g, '');
  if (!/^\d[\d.,]*$/.test(limpio)) return undefined;
  const ultimo = Math.max(limpio.lastIndexOf('.'), limpio.lastIndexOf(','));
  let entero = limpio;
  let decimales = '';
  if (ultimo >= 0) {
    const separadores = limpio.match(/[.,]/g)!;
    const despues = limpio.slice(ultimo + 1);
    const soloMiles = separadores.every((s) => s === separadores[0]) && despues.length === 3;
    if (!soloMiles) {
      entero = limpio.slice(0, ultimo);
      decimales = despues;
      // El separador decimal solo puede aparecer una vez ("1.5.0" no es un monto).
      if (entero.includes(limpio[ultimo]!)) return undefined;
    }
  }
  entero = entero.replace(/[.,]/g, '');
  if (decimales.length > 2) return undefined;
  const centavos = Number(entero) * 100 + Number(decimales.padEnd(2, '0') || 0);
  return Number.isSafeInteger(centavos) && centavos > 0 && centavos <= MONTO_MAXIMO ? centavos : undefined;
}

/** Centavos → texto editable sin separador de miles: 150050 → "1500.50", 150000 → "1500". */
export function montoEditable(centavos: number, separadorDecimal = '.'): string {
  const entero = Math.floor(centavos / 100);
  const resto = centavos % 100;
  return resto ? `${entero}${separadorDecimal}${String(resto).padStart(2, '0')}` : String(entero);
}

/** Cuentas de un proyecto (o de un conjunto de movimientos) en una sola moneda. Todo en centavos. */
export interface ResumenMoneda {
  moneda: string;
  /** Monto acordado, si el proyecto lo tiene en esta moneda. */
  acordado?: number;
  cobrado: number;
  /** Cobros registrados que aún no se pagan. */
  cobrosPendientes: number;
  /**
   * Lo que falta por cobrar: lo que resta del acordado o, si los cobros pendientes suman más
   * (extras fuera del acuerdo), esos cobros.
   */
  porCobrar: number;
  /** Gastos ya pagados. */
  gastado: number;
  gastosPendientes: number;
  /** Cobrado menos gastado: el dinero que de verdad ha quedado. */
  neto: number;
  /** Lo que quedará al cobrar y pagar todo: (acordado o lo cobrado + por cobrar) menos todos los gastos. */
  esperado: number;
}

function vacio(moneda: string): ResumenMoneda {
  return { moneda, cobrado: 0, cobrosPendientes: 0, porCobrar: 0, gastado: 0, gastosPendientes: 0, neto: 0, esperado: 0 };
}

/**
 * Totales por moneda. Las monedas nunca se mezclan ni se convierten. La del monto acordado va
 * primero; el resto, de la que más movimiento tiene a la que menos.
 */
export function resumirFinanzas(movimientos: readonly Movimiento[], presupuesto?: Importe): ResumenMoneda[] {
  const porMoneda = new Map<string, ResumenMoneda>();
  const de = (moneda: string) => {
    let resumen = porMoneda.get(moneda);
    if (!resumen) porMoneda.set(moneda, (resumen = vacio(moneda)));
    return resumen;
  };
  if (presupuesto) de(presupuesto.moneda).acordado = presupuesto.monto;
  for (const m of movimientos) {
    const r = de(m.moneda);
    if (m.tipo === 'cobro') {
      if (m.pagado) r.cobrado += m.monto;
      else r.cobrosPendientes += m.monto;
    } else if (m.pagado) r.gastado += m.monto;
    else r.gastosPendientes += m.monto;
  }
  const resumenes = [...porMoneda.values()];
  for (const r of resumenes) {
    r.porCobrar = Math.max(r.cobrosPendientes, (r.acordado ?? 0) - r.cobrado);
    r.neto = r.cobrado - r.gastado;
    r.esperado = r.cobrado + r.porCobrar - r.gastado - r.gastosPendientes;
  }
  const volumen = (r: ResumenMoneda) => r.cobrado + r.cobrosPendientes + r.gastado + r.gastosPendientes;
  return resumenes.sort(
    (a, b) => Number(b.moneda === presupuesto?.moneda) - Number(a.moneda === presupuesto?.moneda) || volumen(b) - volumen(a),
  );
}

/** Suma resúmenes de varios proyectos, moneda por moneda (de la de más movimiento a la de menos). */
export function sumarResumenes(resumenes: Iterable<ResumenMoneda>): ResumenMoneda[] {
  const porMoneda = new Map<string, ResumenMoneda>();
  for (const r of resumenes) {
    const total = porMoneda.get(r.moneda) ?? vacio(r.moneda);
    porMoneda.set(r.moneda, {
      moneda: r.moneda,
      ...((total.acordado !== undefined || r.acordado !== undefined) && {
        acordado: (total.acordado ?? 0) + (r.acordado ?? 0),
      }),
      cobrado: total.cobrado + r.cobrado,
      cobrosPendientes: total.cobrosPendientes + r.cobrosPendientes,
      porCobrar: total.porCobrar + r.porCobrar,
      gastado: total.gastado + r.gastado,
      gastosPendientes: total.gastosPendientes + r.gastosPendientes,
      neto: total.neto + r.neto,
      esperado: total.esperado + r.esperado,
    });
  }
  const volumen = (r: ResumenMoneda) => r.cobrado + r.porCobrar + r.gastado + r.gastosPendientes;
  return [...porMoneda.values()].sort((a, b) => volumen(b) - volumen(a));
}

/** El más reciente arriba; a igual fecha, el último capturado. */
export function compararMovimientos(a: Movimiento, b: Movimiento): number {
  if (a.fecha !== b.fecha) return a.fecha < b.fecha ? 1 : -1;
  return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
}
