import { format, parseISO } from 'date-fns';
import { CalendarDays, Check, Trash } from 'lucide-react';
import { useState } from 'react';
import { useRepositorios } from '../../data/RepositoryContext';
import { clasificarDeadline } from '../../domain/deadline';
import type { ItemChecklist, Proyecto, Tarea } from '../../domain/types';
import { useDeslizar } from '../../hooks/useDeslizar';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/cn';
import { textoDeadline } from '../../lib/fechas';
import { IconButton } from '../../ui/Button';
import { PuntoColor } from '../../ui/Varios';
import { CheckTarea } from '../tareas/CheckTarea';
import { useEditorTarea } from '../tareas/EditorTareaProvider';
import { useAccionesTarea } from '../tareas/useAccionesTarea';

/** Tiempo que se ve el check antes de guardar (misma microinteracción que en las listas). */
const MS_CHECK = 380;

export interface Seleccion {
  seleccionada: boolean;
  alAlternar: () => void;
}

interface Props {
  tarea: Tarea;
  proyecto?: Proyecto;
  ahora: Date;
  /** En modo selección la fila entera se elige o se suelta con un toque, sin otras acciones. */
  seleccion?: Seleccion;
}

/**
 * Una tarea en el hilo de captura, como un mensaje: hora, texto, sus pasos y el proyecto.
 * Se completa con la casilla o deslizando a la derecha; se elimina deslizando a la izquierda.
 */
export function FilaCaptura({ tarea, proyecto, ahora, seleccion }: Props) {
  const { t, locale } = useI18n();
  const { tareas } = useRepositorios();
  const acciones = useAccionesTarea();
  const { editarTarea } = useEditorTarea();
  const [marcando, setMarcando] = useState(false);
  const hecha = tarea.estado === 'hecha' || marcando;

  const alternar = () => {
    if (marcando) return;
    if (tarea.estado === 'hecha') {
      void acciones.reabrir(tarea);
      return;
    }
    setMarcando(true);
    window.setTimeout(() => void acciones.completar(tarea).finally(() => setMarcando(false)), MS_CHECK);
  };

  const alternarPaso = (paso: ItemChecklist) => {
    const checklist = (tarea.checklist ?? []).map((i) => (i.id === paso.id ? { ...i, hecho: !i.hecho } : i));
    void acciones.conError(tareas.actualizar(tarea.id, { checklist }));
  };

  const { manejadores, desplazamiento, arrastrando, progreso } = useDeslizar({
    alDerecha: seleccion ? undefined : alternar,
    alIzquierda: seleccion ? undefined : () => void acciones.eliminar(tarea),
  });

  const hora = format(parseISO(tarea.createdAt), 'p', { locale });
  const deadline = tarea.deadline && !hecha ? textoDeadline(tarea.deadline, ahora, t, locale) : undefined;
  const claseDeadline = tarea.deadline ? clasificarDeadline(tarea.deadline, ahora) : undefined;

  const meta = (
    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-texto-3">
      <span className="tabular-nums" aria-label={t.captura.capturadaA(hora)}>
        {hora}
      </span>
      {deadline && (
        <span
          className={cn(
            'inline-flex items-center gap-1',
            claseDeadline === 'vencida' ? 'font-medium text-peligro' : claseDeadline === 'hoy' ? 'font-medium text-aviso' : 'text-texto-2',
          )}
        >
          <CalendarDays className="size-3" aria-hidden />
          {deadline}
        </span>
      )}
      {proyecto && (
        <span className="inline-flex min-w-0 items-center gap-1.5 text-texto-2">
          <PuntoColor color={proyecto.color} className="size-1.5" />
          <span className="truncate">{proyecto.nombre}</span>
        </span>
      )}
    </span>
  );

  const titulo = (
    <span
      className={cn(
        'block text-[16px] leading-snug transition-colors duration-200 md:text-[15px]',
        hecha ? 'text-texto-3 line-through decoration-texto-3' : 'text-texto',
      )}
    >
      {tarea.titulo}
    </span>
  );

  return (
    <li>
      <div className="group relative overflow-hidden rounded-xl">
        {desplazamiento !== 0 && (
          <div
            aria-hidden
            className={cn(
              'absolute inset-0 flex items-center px-5 transition-colors',
              desplazamiento > 0 ? 'justify-start' : 'justify-end',
              desplazamiento > 0
                ? progreso >= 1
                  ? 'bg-acento text-sobre-acento'
                  : 'bg-acento-suave text-acento'
                : progreso >= 1
                  ? 'bg-peligro text-sobre-acento'
                  : 'bg-peligro-suave text-peligro',
            )}
          >
            {desplazamiento > 0 ? (
              <Check className="size-5" style={{ transform: `scale(${0.7 + progreso * 0.3})` }} />
            ) : (
              <Trash className="size-5" style={{ transform: `scale(${0.7 + progreso * 0.3})` }} />
            )}
          </div>
        )}

        <div
          {...manejadores}
          className={cn(
            'relative flex touch-pan-y items-start gap-3 rounded-xl px-3 py-2.5 md:py-2',
            seleccion?.seleccionada ? 'bg-acento-suave/70' : 'md:hover:bg-superficie',
            desplazamiento !== 0 && 'bg-fondo',
            !arrastrando && 'transition-[transform,background-color] duration-200 ease-out',
          )}
          style={{ transform: desplazamiento ? `translateX(${desplazamiento}px)` : undefined }}
        >
          {seleccion ? (
            // Modo selección: toda la fila es una casilla.
            <button
              type="button"
              role="checkbox"
              aria-checked={seleccion.seleccionada}
              aria-label={t.captura.seleccionarTarea(tarea.titulo)}
              onClick={seleccion.alAlternar}
              className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left"
            >
              <span className="flex size-[22px] shrink-0 items-center justify-center pt-px">
                <span
                  className={cn(
                    'flex size-[22px] items-center justify-center rounded-md border-2 transition-colors',
                    seleccion.seleccionada ? 'border-acento bg-acento text-sobre-acento' : 'border-borde-fuerte',
                  )}
                >
                  {seleccion.seleccionada && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                {titulo}
                {tarea.checklist && tarea.checklist.length > 0 && (
                  <span className="mt-1 block text-[13px] text-texto-2">
                    {tarea.checklist.map((p) => p.texto).join(' · ')}
                  </span>
                )}
                {meta}
              </span>
            </button>
          ) : (
            <>
              <div className="pt-px">
                <CheckTarea
                  marcada={hecha}
                  prioridad={tarea.prioridad}
                  etiqueta={hecha ? t.tarea.marcarPendiente(tarea.titulo) : t.tarea.marcarHecha(tarea.titulo)}
                  alCambiar={alternar}
                />
              </div>
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => editarTarea(tarea)} className="block w-full cursor-pointer rounded-md py-px text-left">
                  {titulo}
                </button>
                {tarea.checklist && tarea.checklist.length > 0 && (
                  <ul className="mt-1 flex flex-col">
                    {tarea.checklist.map((paso) => (
                      <li key={paso.id} className="flex items-start gap-2">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={paso.hecho}
                          aria-label={t.campos.marcarPaso(paso.texto)}
                          onClick={() => alternarPaso(paso)}
                          className="-m-2 flex size-9 shrink-0 cursor-pointer items-center justify-center"
                        >
                          <span
                            className={cn(
                              'flex size-4 items-center justify-center rounded border-2 transition-colors',
                              paso.hecho ? 'border-acento bg-acento text-sobre-acento' : 'border-borde-fuerte hover:bg-superficie-2',
                            )}
                          >
                            {paso.hecho && <Check className="size-2.5" strokeWidth={3.5} aria-hidden />}
                          </span>
                        </button>
                        <span
                          className={cn(
                            'min-w-0 flex-1 py-0.5 text-[15px] leading-snug md:text-sm',
                            paso.hecho ? 'text-texto-3 line-through decoration-texto-3' : 'text-texto-2',
                          )}
                        >
                          {paso.texto}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {meta}
              </div>
              <IconButton
                etiqueta={t.acciones.eliminar}
                variante="peligro"
                onClick={() => void acciones.eliminar(tarea)}
                className="-my-1 -mr-1.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 max-md:hidden"
              >
                <Trash className="size-4" />
              </IconButton>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
