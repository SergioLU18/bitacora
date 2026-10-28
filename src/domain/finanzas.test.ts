import { describe, expect, it } from 'vitest';
import { montoEditable, parsearMonto, resumirFinanzas, sumarResumenes } from './finanzas';
import type { Movimiento } from './types';

let n = 0;
const mov = (tipo: Movimiento['tipo'], monto: number, extra: Partial<Movimiento> = {}): Movimiento => ({
  id: `m${++n}`,
  proyectoId: 'p',
  tipo,
  concepto: 'x',
  monto,
  moneda: 'MXN',
  fecha: '2026-10-01T06:00:00.000Z',
  pagado: true,
  createdAt: '2026-10-01T06:00:00.000Z',
  updatedAt: '2026-10-01T06:00:00.000Z',
  ...extra,
});

describe('parsearMonto', () => {
  it.each([
    ['1500', 150000],
    ['1,500', 150000],
    ['1.500', 150000],
    ['1,500.50', 150050],
    ['1.500,50', 150050],
    ['1500,5', 150050],
    ['$ 1 500', 150000],
    ['0,50', 50],
    ['1.500.000', 150000000],
    ['2500 MXN', 250000],
  ])('"%s" → %d centavos', (texto, centavos) => {
    expect(parsearMonto(texto)).toBe(centavos);
  });

  it.each(['', 'abc', '0', '1.5.0', '1,5000', '-20'])('rechaza "%s"', (texto) => {
    expect(parsearMonto(texto)).toBeUndefined();
  });

  it('montoEditable es su inverso', () => {
    expect(montoEditable(150050)).toBe('1500.50');
    expect(montoEditable(150000)).toBe('1500');
    expect(montoEditable(150005, ',')).toBe('1500,05');
    expect(parsearMonto(montoEditable(150005, ','))).toBe(150005);
  });
});

describe('resumirFinanzas', () => {
  it('calcula cobrado, por cobrar, gastos, neto y esperado con monto acordado', () => {
    const [r] = resumirFinanzas(
      [mov('cobro', 30000), mov('cobro', 20000, { pagado: false }), mov('gasto', 5000), mov('gasto', 1000, { pagado: false })],
      { monto: 100000, moneda: 'MXN' },
    );
    expect(r).toEqual({
      moneda: 'MXN',
      acordado: 100000,
      cobrado: 30000,
      cobrosPendientes: 20000,
      porCobrar: 70000,
      gastado: 5000,
      gastosPendientes: 1000,
      neto: 25000,
      esperado: 94000,
    });
  });

  it('sin acordado, por cobrar son los cobros pendientes; si exceden el acordado, cuentan ellos', () => {
    expect(resumirFinanzas([mov('cobro', 5000, { pagado: false })])[0]!.porCobrar).toBe(5000);
    const [r] = resumirFinanzas([mov('cobro', 9000), mov('cobro', 4000, { pagado: false })], { monto: 10000, moneda: 'MXN' });
    expect(r!.porCobrar).toBe(4000);
  });

  it('no mezcla monedas y pone primero la del acordado', () => {
    const resumenes = resumirFinanzas([mov('cobro', 99999, { moneda: 'USD' }), mov('cobro', 100)], { monto: 1000, moneda: 'MXN' });
    expect(resumenes.map((r) => [r.moneda, r.cobrado])).toEqual([
      ['MXN', 100],
      ['USD', 99999],
    ]);
    expect(resumenes[1]).not.toHaveProperty('acordado');
  });

  it('sumarResumenes suma por moneda', () => {
    const a = resumirFinanzas([mov('cobro', 100)], { monto: 1000, moneda: 'MXN' });
    const b = resumirFinanzas([mov('gasto', 50), mov('cobro', 10, { moneda: 'USD' })]);
    const total = sumarResumenes([...a, ...b]);
    expect(total.find((r) => r.moneda === 'MXN')).toMatchObject({ acordado: 1000, cobrado: 100, gastado: 50, porCobrar: 900, neto: 50 });
    expect(total.find((r) => r.moneda === 'USD')).toMatchObject({ cobrado: 10 });
  });
});
