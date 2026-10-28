import { parseISO, startOfDay } from 'date-fns';
import { ArrowDownLeft, ArrowUpRight, Check } from 'lucide-react';
import type { Movimiento, Proyecto } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/cn';
import { nombreDia } from '../../lib/fechas';
import { formatearDinero } from '../../lib/numeros';
import { IconButton } from '../../ui/Button';
import { PuntoColor } from '../../ui/Varios';
import { useAccionesMovimiento } from './useAccionesMovimiento';

interface Props {
  movimientos: readonly Movimiento[];
  ahora: Date;
  abrir: (movimiento: Movimiento) => void;
  /** Si se pasa, cada fila muestra su proyecto (vista general). */
  proyectos?: ReadonlyMap<string, Proyecto>;
  /** Con varias monedas en pantalla, los montos llevan su código. */
  conCodigo?: boolean;
}

/** Cobros y gastos: concepto, fecha y monto (+ entra, − sale). Los pendientes se marcan con un toque. */
export function MovimientoLista({ movimientos, ahora, abrir, proyectos, conCodigo }: Props) {
  return (
    <ul className="space-y-0.5">
      {movimientos.map((m) => (
        <Fila key={m.id} movimiento={m} ahora={ahora} alAbrir={() => abrir(m)} proyecto={proyectos?.get(m.proyectoId)} conCodigo={conCodigo} />
      ))}
    </ul>
  );
}

function Fila({
  movimiento: m,
  ahora,
  alAbrir,
  proyecto,
  conCodigo,
}: {
  movimiento: Movimiento;
  ahora: Date;
  alAbrir: () => void;
  proyecto?: Proyecto;
  conCodigo?: boolean;
}) {
  const { t, locale } = useI18n();
  const acciones = useAccionesMovimiento();
  const cobro = m.tipo === 'cobro';
  const vencido = !m.pagado && m.fecha < startOfDay(ahora).toISOString();
  const Icono = cobro ? ArrowDownLeft : ArrowUpRight;

  return (
    <li className="flex items-center gap-1">
      <button
        type="button"
        onClick={alAbrir}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-superficie-2/60"
      >
        <span
          aria-hidden
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-full',
            cobro ? 'bg-acento-suave text-acento' : 'bg-superficie-2 text-texto-2',
          )}
        >
          <Icono className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium md:text-sm">{m.concepto}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-texto-2">
            <span className="sr-only">{t.finanzas.tipo[m.tipo]} · </span>
            <span className={cn('shrink-0', vencido && 'font-medium text-peligro')}>
              {nombreDia(parseISO(m.fecha), ahora, t, locale)}
            </span>
            {!m.pagado && (
              <span
                className={cn(
                  'shrink-0 rounded-full px-1.5 text-[11px] font-semibold',
                  vencido ? 'bg-peligro-suave text-peligro' : 'bg-aviso-suave text-aviso',
                )}
              >
                {vencido ? t.finanzas.vencido : t.finanzas.pendiente}
              </span>
            )}
            {proyecto && (
              <span className="flex min-w-0 items-center gap-1.5">
                <PuntoColor color={proyecto.color} className="size-2" />
                <span className="truncate">{proyecto.nombre}</span>
              </span>
            )}
          </span>
        </span>
        <span
          className={cn(
            'shrink-0 text-[15px] font-semibold tabular-nums md:text-sm',
            !m.pagado ? 'text-texto-3' : cobro ? 'text-acento' : 'text-texto',
          )}
        >
          {formatearDinero(cobro ? m.monto : -m.monto, m.moneda, locale, { signo: true, conCodigo })}
        </span>
      </button>
      {!m.pagado && (
        <IconButton etiqueta={t.finanzas.marcarPagado[m.tipo]} onClick={() => void acciones.marcarPagado(m)} className="md:!size-8">
          <Check className="size-[18px]" />
        </IconButton>
      )}
    </li>
  );
}
