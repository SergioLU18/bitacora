import { ArrowRight } from 'lucide-react';
import { useCallback, useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useRepositorios } from '../../data/RepositoryContext';
import { moverFecha, planearRecorrido, tareasDesde } from '../../domain/recorrido';
import type { Proyecto, Tarea } from '../../domain/types';
import { useAhora } from '../../hooks/useAhora';
import { useI18n } from '../../i18n/I18nProvider';
import { textoDeadline } from '../../lib/fechas';
import { Button } from '../../ui/Button';
import { Campo, Chip, Input, Select, Textarea } from '../../ui/Campos';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';

const SEMANAS = [1, 2] as const;
const DIAS_MAXIMOS = 365;

/**
 * "Atrasar fechas" de un proyecto: elige desde qué tarea, cuántos días y el motivo; se recorren esa
 * tarea, las siguientes y (opcional) la entrega. `disponible` es falso si no hay nada que mover.
 */
export function useAtrasarProyecto(
  proyecto: Proyecto,
  tareas: readonly Tarea[],
): { abrir: () => void; disponible: boolean; hoja: ReactNode } {
  const [estado, setEstado] = useState({ abierto: false, apertura: 0 });
  const abrir = useCallback(() => setEstado((e) => ({ abierto: true, apertura: e.apertura + 1 })), []);
  // Todas las pendientes con fecha, en orden: cualquiera puede ser el punto de partida.
  const candidatas = useMemo(() => tareasDesde(tareas, proyecto.id, new Date(0).toISOString()), [tareas, proyecto.id]);
  const hoja = candidatas.length > 0 && (
    <AtrasarSheet
      key={`atrasar-${estado.apertura}`}
      proyecto={proyecto}
      tareas={tareas}
      candidatas={candidatas}
      abierto={estado.abierto}
      alCerrar={() => setEstado((e) => ({ ...e, abierto: false }))}
    />
  );
  return { abrir, disponible: candidatas.length > 0, hoja };
}

function AtrasarSheet({
  proyecto,
  tareas,
  candidatas,
  abierto,
  alCerrar,
}: {
  proyecto: Proyecto;
  tareas: readonly Tarea[];
  candidatas: readonly Tarea[];
  abierto: boolean;
  alCerrar: () => void;
}) {
  const { t, locale } = useI18n();
  const ahora = useAhora();
  const { proyectos } = useRepositorios();
  const { mostrar } = useToast();
  const ids = { form: useId(), desde: useId(), dias: useId(), motivo: useId(), entrega: useId() };
  const [desdeId, setDesdeId] = useState(candidatas[0]!.id);
  const [diasTexto, setDiasTexto] = useState('7');
  const [motivo, setMotivo] = useState('');
  const [moverEntrega, setMoverEntrega] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const fecha = (iso: string) => textoDeadline(iso, ahora, t, locale);
  const desde = (candidatas.find((c) => c.id === desdeId) ?? candidatas[0]!).deadline!;
  const dias = Number(diasTexto);
  const diasValidos = Number.isInteger(dias) && dias > 0 && dias <= DIAS_MAXIMOS;
  // Se planea siempre con la entrega para saber si la casilla aplica.
  const plan = diasValidos ? planearRecorrido(proyecto, tareas, { desde, dias, moverEntrega: true }) : undefined;
  const conEntrega = moverEntrega && !!plan?.entrega;

  const guardar = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!plan || guardando) return;
    setGuardando(true);
    try {
      const hecho = await proyectos.recorrerFechas(proyecto.id, { desde, dias, moverEntrega: conEntrega, motivo });
      mostrar({
        mensaje: t.atrasar.hecho(dias),
        acciones: [
          {
            texto: t.acciones.deshacer,
            alHacer: () =>
              void proyectos.recorrerFechas(proyecto.id, {
                desde: moverFecha(desde, dias),
                dias: -dias,
                moverEntrega: !!hecho.entrega,
              }),
          },
        ],
      });
      alCerrar();
    } catch (error) {
      console.error(error);
      mostrar({ mensaje: t.errores.generico, tono: 'error' });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Sheet
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={t.atrasar.titulo}
      pie={
        <div className="ml-auto flex gap-2">
          <Button onClick={alCerrar} className="max-sm:hidden">
            {t.acciones.cancelar}
          </Button>
          <Button type="submit" form={ids.form} variante="primario" disabled={!plan || guardando}>
            {t.atrasar.titulo}
          </Button>
        </div>
      }
    >
      <form
        id={ids.form}
        onSubmit={guardar}
        onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && void guardar()}
        className="flex flex-col gap-5"
      >
        <Campo etiqueta={t.atrasar.desde} htmlFor={ids.desde} ayuda={t.atrasar.desdeAyuda}>
          <Select id={ids.desde} value={desdeId} onChange={(e) => setDesdeId(e.target.value)}>
            {candidatas.map((c) => (
              <option key={c.id} value={c.id}>
                {fecha(c.deadline!)} · {c.titulo}
              </option>
            ))}
          </Select>
        </Campo>

        <Campo etiqueta={t.atrasar.dias} htmlFor={ids.dias}>
          <div className="flex flex-wrap gap-2">
            {SEMANAS.map((n) => (
              <Chip key={n} activo={dias === n * 7} alCambiar={() => setDiasTexto(String(n * 7))}>
                {t.atrasar.semanas(n)}
              </Chip>
            ))}
          </div>
          <Input
            id={ids.dias}
            type="number"
            inputMode="numeric"
            min={1}
            max={DIAS_MAXIMOS}
            step={1}
            value={diasTexto}
            onChange={(e) => setDiasTexto(e.target.value)}
            className="mt-1"
          />
        </Campo>

        <Campo etiqueta={t.atrasar.motivo} htmlFor={ids.motivo}>
          <Textarea
            id={ids.motivo}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder={t.atrasar.motivoPlaceholder}
            rows={2}
          />
        </Campo>

        {plan?.entrega && (
          <label htmlFor={ids.entrega} className="flex cursor-pointer items-start gap-3 rounded-xl bg-superficie-2 p-3 text-sm">
            <input
              id={ids.entrega}
              type="checkbox"
              checked={moverEntrega}
              onChange={(e) => setMoverEntrega(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--acento)]"
            />
            <span className="font-medium text-texto">{t.atrasar.moverEntrega(fecha(plan.entrega.de), fecha(plan.entrega.a))}</span>
          </label>
        )}

        {plan && (
          <section aria-label={t.atrasar.vistaPrevia(plan.tareas.length)}>
            <h3 className="mb-2 text-[13px] font-medium text-texto-2">{t.atrasar.vistaPrevia(plan.tareas.length)}</h3>
            <ul className="divide-y divide-borde rounded-xl border border-borde">
              {plan.tareas.map(({ tarea, de, a }) => (
                <li key={tarea.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{tarea.titulo}</span>
                  <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-texto-2 tabular-nums">
                    <span className="line-through decoration-texto-3">{fecha(de)}</span>
                    <ArrowRight className="size-3.5" aria-hidden />
                    <span className="font-medium text-texto">{fecha(a)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </form>
    </Sheet>
  );
}
