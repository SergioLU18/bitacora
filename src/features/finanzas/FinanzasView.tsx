import { addMonths, addYears, startOfMonth, startOfYear } from 'date-fns';
import { Plus, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMovimientos } from '../../data/hooks';
import { useMapaProyectos } from '../../data/hooks/derivados';
import { resumirFinanzas, sumarResumenes, type ResumenMoneda } from '../../domain/finanzas';
import type { Movimiento, Proyecto } from '../../domain/types';
import { useAhora } from '../../hooks/useAhora';
import { useI18n } from '../../i18n/I18nProvider';
import { formatearDinero } from '../../lib/numeros';
import { Button, IconButton } from '../../ui/Button';
import { Segmentado } from '../../ui/Campos';
import { Pagina, Seccion } from '../../ui/Pagina';
import { BarraProgreso, EstadoVacio, ListaCargando, PuntoColor } from '../../ui/Varios';
import { Dato } from './FinanzasProyecto';
import { MovimientoLista } from './MovimientoLista';
import { useEditorMovimiento } from './MovimientoSheet';

const PERIODOS = ['mes', 'anio', 'todo'] as const;
type Periodo = (typeof PERIODOS)[number];

function rangoDe(periodo: Periodo, ahora: Date): { desde?: string; hasta?: string } {
  if (periodo === 'todo') return {};
  const desde = periodo === 'mes' ? startOfMonth(ahora) : startOfYear(ahora);
  const hasta = periodo === 'mes' ? addMonths(desde, 1) : addYears(desde, 1);
  return { desde: desde.toISOString(), hasta: hasta.toISOString() };
}

interface PorCobrarProyecto {
  proyecto: Proyecto;
  resumen: ResumenMoneda;
}

/**
 * Finanzas de todos los proyectos. Cobrado, gastos y neto son del periodo elegido; "por cobrar"
 * es siempre lo pendiente a hoy. Cada moneda se suma por separado.
 */
export function FinanzasView() {
  const { t, locale } = useI18n();
  const ahora = useAhora();
  const proyectos = useMapaProyectos();
  const consulta = useMovimientos();
  const editor = useEditorMovimiento();

  // El periodo vive en la URL para conservarlo al volver atrás.
  const [params, setParams] = useSearchParams();
  const periodo: Periodo = PERIODOS.find((p) => p === params.get('periodo')) ?? 'mes';
  const cambiarPeriodo = (p: Periodo) => setParams(p === 'mes' ? {} : { periodo: p }, { replace: true });
  const rango = rangoDe(periodo, ahora);

  const datos = useMemo(() => {
    const todos = consulta.datos ?? [];
    const delPeriodo = todos.filter((m) => (!rango.desde || m.fecha >= rango.desde) && (!rango.hasta || m.fecha < rango.hasta));

    const porProyecto = new Map<string, Movimiento[]>();
    for (const m of todos) porProyecto.set(m.proyectoId, [...(porProyecto.get(m.proyectoId) ?? []), m]);
    const porCobrar: PorCobrarProyecto[] = [];
    const resumenesProyectos: ResumenMoneda[] = [];
    for (const proyecto of proyectos.values()) {
      if (!proyecto.presupuesto && !porProyecto.has(proyecto.id)) continue;
      for (const resumen of resumirFinanzas(porProyecto.get(proyecto.id) ?? [], proyecto.presupuesto)) {
        resumenesProyectos.push(resumen);
        if (resumen.porCobrar > 0) porCobrar.push({ proyecto, resumen });
      }
    }
    porCobrar.sort((a, b) => b.resumen.porCobrar - a.resumen.porCobrar);

    // Totales: lo del periodo y, aparte, lo que falta por cobrar a hoy.
    const periodoPorMoneda = new Map(resumirFinanzas(delPeriodo).map((r) => [r.moneda, r]));
    const pendientePorMoneda = new Map(sumarResumenes(resumenesProyectos).map((r) => [r.moneda, r.porCobrar]));
    const monedas = [...new Set([...periodoPorMoneda.keys(), ...pendientePorMoneda.keys()])];
    const totales = monedas.map((moneda) => ({
      moneda,
      periodo: periodoPorMoneda.get(moneda),
      porCobrar: pendientePorMoneda.get(moneda) ?? 0,
    }));

    return { delPeriodo, porCobrar, totales, hayAlgo: todos.length > 0 || resumenesProyectos.length > 0 };
  }, [consulta.datos, proyectos, rango.desde, rango.hasta]);

  const hayProyectos = [...proyectos.values()].some((p) => p.estado !== 'archivado');
  const varias = datos.totales.length > 1;
  const nuevo = () => editor.abrir();

  return (
    <Pagina
      titulo={t.nav.finanzas}
      subtitulo={t.finanzas.subtitulo}
      acciones={
        hayProyectos && (
          <>
            <Button variante="primario" icono={<Plus className="size-4" />} onClick={nuevo} className="max-md:hidden">
              {t.acciones.nuevoMovimiento}
            </Button>
            <IconButton etiqueta={t.acciones.nuevoMovimiento} onClick={nuevo} className="md:hidden">
              <Plus className="size-5" />
            </IconButton>
          </>
        )
      }
    >
      {consulta.estado === 'cargando' && <ListaCargando />}

      {consulta.estado === 'listo' && !datos.hayAlgo && (
        <EstadoVacio
          icono={Wallet}
          titulo={t.finanzas.vacioGlobalTitulo}
          texto={hayProyectos ? t.finanzas.vacioGlobalTexto : t.finanzas.sinProyectos}
          accion={
            hayProyectos && (
              <Button variante="primario" icono={<Plus className="size-4" />} onClick={nuevo}>
                {t.acciones.nuevoMovimiento}
              </Button>
            )
          }
        />
      )}

      {consulta.estado === 'listo' && datos.hayAlgo && (
        <>
          <Segmentado
            etiqueta={t.finanzas.periodo}
            opciones={PERIODOS}
            valor={periodo}
            alCambiar={cambiarPeriodo}
            className="mb-6 sm:w-96"
            render={(p) => t.finanzas.periodos[p]}
          />

          {datos.totales.map(({ moneda, periodo: r, porCobrar }) => {
            const dinero = (centavos: number) => formatearDinero(centavos, moneda, locale, { redondo: true, conCodigo: varias });
            const neto = r?.neto ?? 0;
            return (
              <section
                key={moneda}
                aria-label={t.finanzas.totales(moneda)}
                className="mb-4 rounded-2xl border border-borde bg-superficie p-4 md:p-5"
              >
                <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
                  <Dato etiqueta={t.finanzas.cobrado} valor={dinero(r?.cobrado ?? 0)} tono="acento" />
                  <Dato
                    etiqueta={t.finanzas.gastos}
                    valor={dinero(r?.gastado ?? 0)}
                    ayuda={r?.gastosPendientes ? t.finanzas.porPagar(dinero(r.gastosPendientes)) : undefined}
                  />
                  <Dato etiqueta={t.finanzas.neto} valor={dinero(neto)} tono={neto < 0 ? 'peligro' : undefined} />
                  <Dato
                    etiqueta={t.finanzas.porCobrar}
                    valor={dinero(porCobrar)}
                    ayuda={t.finanzas.alDia}
                    tono={porCobrar > 0 ? 'aviso' : undefined}
                  />
                </dl>
              </section>
            );
          })}

          {datos.porCobrar.length > 0 && (
            <Seccion titulo={t.finanzas.porCobrarProyectos} contador={datos.porCobrar.length} className="mt-8">
              <ul className="space-y-0.5">
                {datos.porCobrar.map(({ proyecto, resumen }) => (
                  <FilaPorCobrar key={`${proyecto.id}:${resumen.moneda}`} proyecto={proyecto} resumen={resumen} conCodigo={varias} />
                ))}
              </ul>
            </Seccion>
          )}

          <Seccion titulo={t.finanzas.movimientos} contador={datos.delPeriodo.length} className="mt-8">
            {datos.delPeriodo.length > 0 ? (
              <MovimientoLista movimientos={datos.delPeriodo} ahora={ahora} abrir={editor.abrir} proyectos={proyectos} conCodigo={varias} />
            ) : (
              <p className="px-1 py-6 text-[15px] text-texto-2 md:text-sm">{t.finanzas.sinMovimientos}</p>
            )}
          </Seccion>
        </>
      )}
      {editor.editor}
    </Pagina>
  );
}

function FilaPorCobrar({ proyecto, resumen: r, conCodigo }: { proyecto: Proyecto; resumen: ResumenMoneda; conCodigo: boolean }) {
  const { t, locale } = useI18n();
  const dinero = (centavos: number) => formatearDinero(centavos, r.moneda, locale, { conCodigo });
  const porcentaje = r.acordado ? Math.min(100, Math.round((r.cobrado / r.acordado) * 100)) : undefined;

  return (
    <li>
      <Link
        to={`/proyectos/${proyecto.id}?seccion=finanzas`}
        className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-superficie-2/60"
      >
        <PuntoColor color={proyecto.color} className="mx-1" />
        <div className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium md:text-sm">
            {proyecto.nombre}
            {proyecto.cliente && <span className="font-normal text-texto-3"> · {proyecto.cliente}</span>}
          </span>
          {porcentaje !== undefined && r.acordado !== undefined && (
            <div className="mt-1.5 flex items-center gap-2">
              <BarraProgreso
                porcentaje={porcentaje}
                color={proyecto.color}
                etiqueta={t.finanzas.cobradoAria(porcentaje)}
                className="w-24 shrink-0 sm:w-32"
              />
              <span className="truncate text-[13px] text-texto-2 tabular-nums">
                {dinero(r.cobrado)} {t.finanzas.deAcordado(dinero(r.acordado))}
              </span>
            </div>
          )}
        </div>
        <span className="shrink-0 text-[15px] font-semibold text-aviso tabular-nums md:text-sm">{dinero(r.porCobrar)}</span>
      </Link>
    </li>
  );
}
