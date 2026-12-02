import { addDays, differenceInCalendarDays, parseISO, startOfDay } from 'date-fns';
import type { FechaISO, Proyecto, Tarea } from './types';

/**
 * Recorrer fechas: cuando un proyecto se atrasa (o adelanta), mover juntas la tarea donde empieza
 * el cambio, todas las pendientes que vienen después y, si se quiere, la entrega estimada.
 */

export interface OpcionesRecorrido {
  /** Fecha de corte: se mueven las tareas con deadline desde ese día (el día completo cuenta). */
  desde: FechaISO;
  /** Días naturales: positivo atrasa, negativo adelanta. */
  dias: number;
  moverEntrega: boolean;
  /** Tareas que no se mueven (p. ej. la que el usuario ya cambió a mano). */
  excluir?: readonly string[];
}

export interface TareaRecorrida {
  tarea: Tarea;
  de: FechaISO;
  a: FechaISO;
}

export interface PlanRecorrido {
  tareas: TareaRecorrida[];
  entrega?: { de: FechaISO; a: FechaISO };
}

/** Mueve una fecha `dias` días naturales conservando la hora local. */
export function moverFecha(iso: FechaISO, dias: number): FechaISO {
  return addDays(parseISO(iso), dias).toISOString();
}

/** Días naturales entre dos fechas (según el calendario local). */
export function diasEntre(de: FechaISO, a: FechaISO): number {
  return differenceInCalendarDays(parseISO(a), parseISO(de));
}

function corte(desde: FechaISO): FechaISO {
  return startOfDay(parseISO(desde)).toISOString();
}

/** Tareas pendientes del proyecto con deadline desde el día de `desde`, en orden de fecha. */
export function tareasDesde(
  tareas: readonly Tarea[],
  proyectoId: string,
  desde: FechaISO,
  excluir: readonly string[] = [],
): Tarea[] {
  const limite = corte(desde);
  return tareas
    .filter(
      (t) =>
        t.proyectoId === proyectoId &&
        !t.eliminadoEn &&
        t.estado !== 'hecha' &&
        t.deadline !== undefined &&
        t.deadline >= limite &&
        !excluir.includes(t.id),
    )
    .sort((a, b) => (a.deadline! < b.deadline! ? -1 : a.deadline! > b.deadline! ? 1 : 0));
}

export function planearRecorrido(proyecto: Proyecto, tareas: readonly Tarea[], opciones: OpcionesRecorrido): PlanRecorrido {
  const { desde, dias, moverEntrega, excluir } = opciones;
  const movidas = tareasDesde(tareas, proyecto.id, desde, excluir).map((tarea) => ({
    tarea,
    de: tarea.deadline!,
    a: moverFecha(tarea.deadline!, dias),
  }));
  const entrega = proyecto.entregaEstimada;
  const conEntrega = moverEntrega && entrega !== undefined && !proyecto.entregadoEn && entrega >= corte(desde);
  return {
    tareas: movidas,
    ...(conEntrega && { entrega: { de: entrega, a: moverFecha(entrega, dias) } }),
  };
}
