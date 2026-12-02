import { format, parseISO } from 'date-fns';
import { ArrowUp, ChevronDown, Merge, MessageSquarePlus, SquareCheck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useProyectos, useTareas } from '../../data/hooks';
import { useMapaProyectos } from '../../data/hooks/derivados';
import { usePreferencia } from '../../data/hooks/usePreferencia';
import { useRepositorios } from '../../data/RepositoryContext';
import type { Tarea } from '../../domain/types';
import { unirTareas } from '../../domain/unir';
import { useAhora } from '../../hooks/useAhora';
import { useI18n } from '../../i18n/I18nProvider';
import { cn } from '../../lib/cn';
import { nombreDia } from '../../lib/fechas';
import { Button, IconButton } from '../../ui/Button';
import { Pagina } from '../../ui/Pagina';
import { useToast } from '../../ui/Toast';
import { EstadoVacio, ListaCargando, PuntoColor } from '../../ui/Varios';
import { useAccionesTarea } from '../tareas/useAccionesTarea';
import { FilaCaptura } from './FilaCaptura';

/** Tareas que se muestran de entrada; «Mostrar anteriores» añade otras tantas. */
const LOTE = 40;
const CLAVE_PROYECTO = 'captura.proyectoId';

const porCreacion = (a: Tarea, b: Tarea) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0);

interface GrupoDia {
  clave: string;
  fecha: Date;
  tareas: Tarea[];
}

/** Agrupa tareas consecutivas por el día en que se capturaron (separadores como en un chat). */
function agruparPorDia(tareas: readonly Tarea[]): GrupoDia[] {
  const grupos: GrupoDia[] = [];
  for (const tarea of tareas) {
    const fecha = parseISO(tarea.createdAt);
    const clave = format(fecha, 'yyyy-MM-dd');
    const ultimo = grupos.at(-1);
    if (ultimo?.clave === clave) ultimo.tareas.push(tarea);
    else grupos.push({ clave, fecha, tareas: [tarea] });
  }
  return grupos;
}

/**
 * Captura tipo chat para juntas: cada línea con Enter es una tarea, en orden de llegada.
 * Varias se pueden unir en una (las demás pasan a ser su checklist) y todo se marca desde aquí.
 */
export function CapturaView() {
  const { t, locale } = useI18n();
  const ahora = useAhora();
  const mapaProyectos = useMapaProyectos();
  const proyectos = useProyectos({ estados: ['activo', 'pausado'] });
  const { tareas: repo } = useRepositorios();
  const acciones = useAccionesTarea();
  const { mostrar } = useToast();
  const consulta = useTareas();

  const [proyectoGuardado, guardarProyecto] = usePreferencia<string>(CLAVE_PROYECTO, '');
  // Si el proyecto guardado ya no está activo, se captura sin proyecto.
  const proyectoId = proyectos.datos?.some((p) => p.id === proyectoGuardado) ? proyectoGuardado : '';
  const proyecto = proyectoId ? mapaProyectos.get(proyectoId) : undefined;

  const [texto, setTexto] = useState('');
  const [limite, setLimite] = useState(LOTE);
  const [seleccion, setSeleccion] = useState<ReadonlySet<string> | null>(null);
  const refTexto = useRef<HTMLTextAreaElement>(null);

  const todas = useMemo(() => [...(consulta.datos ?? [])].sort(porCreacion), [consulta.datos]);
  const visibles = todas.slice(Math.max(0, todas.length - limite));
  const grupos = useMemo(() => agruparPorDia(visibles), [visibles]);

  // Como en un chat: al entrar y con cada tarea nueva, el final queda a la vista.
  const totalAnterior = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (consulta.estado !== 'listo') return;
    const primera = totalAnterior.current === undefined;
    if (primera || todas.length > (totalAnterior.current ?? 0)) {
      requestAnimationFrame(() =>
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: primera ? 'instant' : 'smooth' }),
      );
    }
    totalAnterior.current = todas.length;
  }, [consulta.estado, todas.length]);

  // En escritorio se puede empezar a escribir de inmediato; en móvil el teclado se abre al tocar.
  useEffect(() => {
    if (window.matchMedia('(min-width: 48rem)').matches) refTexto.current?.focus();
  }, []);

  // Mientras esta vista está abierta, los toasts suben para no tapar la barra de escritura (ver Toast.tsx).
  useEffect(() => {
    document.documentElement.style.setProperty('--barra-fija', '6.5rem');
    return () => {
      document.documentElement.style.removeProperty('--barra-fija');
    };
  }, []);

  const enviar = async () => {
    const titulo = texto.trim();
    if (!titulo) return;
    setTexto('');
    const ok = await acciones.conError(repo.crear({ titulo, ...(proyectoId && { proyectoId }) }));
    if (!ok) setTexto(titulo);
    refTexto.current?.focus();
  };

  const alTeclear = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter agrega; Shift+Enter hace salto de línea.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void enviar();
    }
  };

  const alternarSeleccion = (id: string) =>
    setSeleccion((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });

  const unir = async () => {
    const elegidas = todas.filter((x) => seleccion?.has(x.id));
    const union = unirTareas(elegidas);
    if (!union) return;
    const ok = await acciones.conError(
      (async () => {
        await repo.actualizar(union.principal.id, union.cambios);
        for (const x of union.absorbidas) await repo.eliminar(x.id);
      })(),
    );
    if (!ok) return;
    setSeleccion(null);
    mostrar({
      mensaje: t.captura.unidas(elegidas.length),
      acciones: [
        {
          texto: t.acciones.deshacer,
          alHacer: () =>
            void acciones.conError(
              (async () => {
                for (const x of union.absorbidas) await repo.restaurar(x.id);
                await repo.actualizar(union.principal.id, union.revertir);
              })(),
            ),
        },
      ],
    });
  };

  const hayTareas = todas.length > 0;
  const seleccionadas = seleccion?.size ?? 0;

  return (
    <Pagina
      titulo={t.nav.captura}
      subtitulo={t.captura.subtitulo}
      acciones={
        hayTareas &&
        (seleccion ? (
          <Button variante="ghost" onClick={() => setSeleccion(null)}>
            {t.acciones.cancelar}
          </Button>
        ) : (
          <Button variante="ghost" icono={<SquareCheck className="size-4" />} onClick={() => setSeleccion(new Set())}>
            {t.captura.seleccionar}
          </Button>
        ))
      }
    >
      {/* Deja sitio para la barra fija de abajo y, en iOS, para el teclado. */}
      <div className="pb-8" style={{ paddingBottom: 'calc(2rem + var(--teclado))' }}>
        {consulta.estado === 'cargando' && <ListaCargando />}
        {consulta.estado === 'listo' && !hayTareas && (
          <EstadoVacio icono={MessageSquarePlus} titulo={t.captura.vacioTitulo} texto={t.captura.vacioTexto} />
        )}
        {todas.length > limite && (
          <div className="mb-4 flex justify-center">
            <Button variante="ghost" onClick={() => setLimite((n) => n + LOTE)}>
              {t.captura.anteriores}
            </Button>
          </div>
        )}
        {grupos.map((grupo) => (
          <section key={grupo.clave} aria-label={nombreDia(grupo.fecha, ahora, t, locale)}>
            <div className="my-3 flex justify-center">
              <span className="rounded-full bg-superficie-2 px-3 py-1 text-xs font-medium text-texto-2">
                {nombreDia(grupo.fecha, ahora, t, locale)}
              </span>
            </div>
            <ul className="-mx-3 flex flex-col">
              {grupo.tareas.map((tarea) => (
                <FilaCaptura
                  key={tarea.id}
                  tarea={tarea}
                  proyecto={tarea.proyectoId ? mapaProyectos.get(tarea.proyectoId) : undefined}
                  ahora={ahora}
                  seleccion={
                    seleccion ? { seleccionada: seleccion.has(tarea.id), alAlternar: () => alternarSeleccion(tarea.id) } : undefined
                  }
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      {/* Barra fija: sobre la navegación inferior en móvil (y sobre el teclado en iOS), al pie en escritorio.
          Va en un portal porque la vista entra con una animación con transform, que durante unos
          milisegundos haría que `fixed` se midiera respecto al contenedor y no a la ventana. */}
      {createPortal(
      <div
        className={cn(
          'fixed inset-x-0 z-20 border-t border-borde bg-fondo/90 backdrop-blur-xl transition-[bottom] duration-250 ease-out',
          'bottom-[max(calc(env(safe-area-inset-bottom)+3.25rem),var(--teclado))] md:bottom-0 md:left-[248px]',
        )}
      >
        <div className="px-safe py-2.5 md:px-10 md:py-4 xl:px-14">
          {seleccion ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium md:text-sm">{t.captura.seleccionadas(seleccionadas)}</p>
                <p className="text-xs text-texto-2">{t.captura.unirAyuda}</p>
              </div>
              <Button variante="primario" icono={<Merge className="size-4" />} disabled={seleccionadas < 2} onClick={() => void unir()}>
                {t.captura.unir}
              </Button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void enviar();
              }}
              className="flex flex-col gap-2"
            >
              <label className="relative inline-flex h-8 w-fit max-w-full cursor-pointer items-center gap-1.5 rounded-full bg-superficie-2 pr-2.5 pl-3 text-[13px] font-medium text-texto-2 hover:text-texto">
                <PuntoColor color={proyecto?.color ?? 'var(--borde-fuerte)'} className="size-2" />
                <span className="truncate">{proyecto?.nombre ?? t.campos.sinProyecto}</span>
                <ChevronDown className="size-3.5 shrink-0" aria-hidden />
                <span className="sr-only">{t.captura.proyectoPara}</span>
                <select
                  value={proyectoId}
                  onChange={(e) => guardarProyecto(e.target.value)}
                  aria-label={t.captura.proyectoPara}
                  className="absolute inset-0 cursor-pointer opacity-0"
                >
                  <option value="">{t.campos.sinProyecto}</option>
                  {proyectos.datos?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-end gap-2 rounded-2xl border border-borde bg-superficie p-1.5 pl-4 shadow-sm focus-within:border-acento focus-within:ring-3 focus-within:ring-acento-suave">
                <textarea
                  ref={refTexto}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  onKeyDown={alTeclear}
                  placeholder={t.captura.placeholder}
                  aria-label={t.campos.titulo}
                  rows={1}
                  enterKeyHint="send"
                  autoCapitalize="sentences"
                  className="field-sizing-content max-h-32 min-h-8 flex-1 resize-none self-center bg-transparent py-1.5 text-[16px] leading-snug placeholder:text-texto-3 focus:outline-none md:text-[15px]"
                />
                <IconButton type="submit" etiqueta={t.captura.enviar} variante="primario" disabled={!texto.trim()} className="!size-9 !rounded-xl">
                  <ArrowUp className="size-5" strokeWidth={2.5} />
                </IconButton>
              </div>
            </form>
          )}
        </div>
      </div>,
        document.body,
      )}
    </Pagina>
  );
}
