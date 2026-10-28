import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, Wallet } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { resumirFinanzas, type ResumenMoneda } from '../../domain/finanzas';
import type { Movimiento, Proyecto, TipoMovimiento } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/cn';
import { formatearDinero } from '../../lib/numeros';
import { Button, IconButton } from '../../ui/Button';
import { Seccion } from '../../ui/Pagina';
import { BarraProgreso, EstadoVacio, ListaCargando } from '../../ui/Varios';
import { MovimientoLista } from './MovimientoLista';

interface Props {
  proyecto: Proyecto;
  movimientos: readonly Movimiento[] | undefined;
  ahora: Date;
  abrir: (destino?: TipoMovimiento | Movimiento) => void;
  editarAcordado: () => void;
}

/** Pestaña Finanzas de un proyecto: lo acordado, lo cobrado, lo gastado y cada movimiento. */
export function FinanzasProyecto({ proyecto, movimientos, ahora, abrir, editarAcordado }: Props) {
  const { t } = useI18n();
  const { resumenes, pendientes, pagados } = useMemo(() => {
    const lista = movimientos ?? [];
    return {
      resumenes: resumirFinanzas(lista, proyecto.presupuesto),
      // Lo pendiente, del que vence antes al que vence después.
      pendientes: lista.filter((m) => !m.pagado).reverse(),
      pagados: lista.filter((m) => m.pagado),
    };
  }, [movimientos, proyecto.presupuesto]);

  if (!movimientos) return <ListaCargando filas={3} />;

  const botones = (
    <div className="flex flex-wrap gap-2">
      <Button variante="primario" icono={<ArrowDownLeft className="size-4" />} onClick={() => abrir('cobro')}>
        {t.finanzas.registrar.cobro}
      </Button>
      <Button icono={<ArrowUpRight className="size-4" />} onClick={() => abrir('gasto')}>
        {t.finanzas.registrar.gasto}
      </Button>
    </div>
  );

  if (movimientos.length === 0 && !proyecto.presupuesto) {
    return (
      <EstadoVacio
        icono={Wallet}
        titulo={t.finanzas.vacioTitulo}
        texto={t.finanzas.vacioTexto}
        accion={
          <div className="flex flex-col items-center gap-3">
            {botones}
            <Button variante="ghost" icono={<Plus className="size-4" />} onClick={editarAcordado}>
              {t.finanzas.definirAcordado}
            </Button>
          </div>
        }
      />
    );
  }

  const varias = resumenes.length > 1;
  return (
    <>
      {resumenes.map((r) => (
        <TarjetaResumen
          key={r.moneda}
          resumen={r}
          color={proyecto.color}
          conCodigo={varias}
          editarAcordado={r.moneda === proyecto.presupuesto?.moneda ? editarAcordado : undefined}
        />
      ))}
      {!proyecto.presupuesto && (
        <button
          type="button"
          onClick={editarAcordado}
          className="-mt-1 mb-4 flex h-10 cursor-pointer items-center gap-2 px-1 text-[15px] text-texto-2 transition-colors hover:text-acento md:text-sm"
        >
          <Plus className="size-4" aria-hidden />
          {t.finanzas.definirAcordado}
        </button>
      )}
      <div className="mb-8">{botones}</div>

      {pendientes.length > 0 && (
        <Seccion titulo={t.finanzas.pendientes} contador={pendientes.length} tono="aviso">
          <MovimientoLista movimientos={pendientes} ahora={ahora} abrir={abrir} conCodigo={varias} />
        </Seccion>
      )}
      {pagados.length > 0 && (
        <Seccion titulo={t.finanzas.movimientos} contador={pagados.length}>
          <MovimientoLista movimientos={pagados} ahora={ahora} abrir={abrir} conCodigo={varias} />
        </Seccion>
      )}
    </>
  );
}

function TarjetaResumen({
  resumen: r,
  color,
  conCodigo,
  editarAcordado,
}: {
  resumen: ResumenMoneda;
  color: string;
  conCodigo: boolean;
  editarAcordado?: () => void;
}) {
  const { t, locale } = useI18n();
  const dinero = (centavos: number) => formatearDinero(centavos, r.moneda, locale, { conCodigo });
  const porcentaje = r.acordado ? Math.min(100, Math.round((r.cobrado / r.acordado) * 100)) : undefined;

  return (
    <section aria-label={t.finanzas.totales(r.moneda)} className="mb-4 rounded-2xl border border-borde bg-superficie p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-texto-2">{t.finanzas.cobrado}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="text-3xl font-bold tracking-tight tabular-nums">{dinero(r.cobrado)}</span>
            {r.acordado !== undefined && (
              <span className="text-[15px] text-texto-2 md:text-sm">{t.finanzas.deAcordado(dinero(r.acordado))}</span>
            )}
          </p>
        </div>
        {editarAcordado && (
          <IconButton etiqueta={t.finanzas.acordado} onClick={editarAcordado} className="-mt-1 -mr-2">
            <Pencil className="size-[18px]" />
          </IconButton>
        )}
      </div>
      {porcentaje !== undefined && (
        <BarraProgreso porcentaje={porcentaje} color={color} etiqueta={t.finanzas.cobradoAria(porcentaje)} className="mt-3" />
      )}
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
        <Dato etiqueta={t.finanzas.porCobrar} valor={dinero(r.porCobrar)} tono={r.porCobrar > 0 ? 'aviso' : undefined} />
        <Dato
          etiqueta={t.finanzas.gastos}
          valor={dinero(r.gastado + r.gastosPendientes)}
          ayuda={r.gastosPendientes > 0 ? t.finanzas.porPagar(dinero(r.gastosPendientes)) : undefined}
        />
        <Dato etiqueta={t.finanzas.neto} valor={dinero(r.neto)} ayuda={t.finanzas.netoAyuda} tono={r.neto < 0 ? 'peligro' : undefined} />
        <Dato
          etiqueta={t.finanzas.esperado}
          valor={dinero(r.esperado)}
          ayuda={t.finanzas.esperadoAyuda}
          tono={r.esperado < 0 ? 'peligro' : undefined}
        />
      </dl>
    </section>
  );
}

/** Par etiqueta / cifra de un resumen (dentro de un <dl>). */
export function Dato({
  etiqueta,
  valor,
  ayuda,
  tono,
}: {
  etiqueta: string;
  valor: string;
  ayuda?: ReactNode;
  tono?: 'aviso' | 'peligro' | 'acento';
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-texto-2">{etiqueta}</dt>
      <dd
        className={cn(
          'mt-0.5 text-[17px] font-semibold tracking-tight break-words tabular-nums',
          tono === 'aviso' && 'text-aviso',
          tono === 'peligro' && 'text-peligro',
          tono === 'acento' && 'text-acento',
        )}
      >
        {valor}
      </dd>
      {ayuda && <dd className="text-xs text-texto-3">{ayuda}</dd>}
    </div>
  );
}
