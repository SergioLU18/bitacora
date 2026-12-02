import type { CambiosTarea, NuevoItemChecklist, Prioridad, Tarea } from './types';

const PESO_PRIORIDAD: Record<Prioridad, number> = { baja: 0, media: 1, alta: 2 };

export interface ResultadoUnion {
  /** La tarea que sobrevive (la capturada primero). */
  principal: Tarea;
  /** Las que se funden en ella y se eliminan. */
  absorbidas: Tarea[];
  /** Cambios que hay que aplicar a la principal. */
  cambios: CambiosTarea;
  /** Cambios que la dejan como estaba (para "Deshacer"). */
  revertir: CambiosTarea;
}

/**
 * Une varias tareas capturadas al vuelo en una sola. La más antigua queda como tarea; las demás
 * pasan a ser pasos de su checklist (con sus propios pasos detrás, aplanados). Se conservan la
 * fecha límite más próxima y la prioridad más alta; el proyecto de la principal o, si no tiene,
 * el primero que aparezca. Las notas se juntan.
 */
export function unirTareas(tareas: readonly Tarea[]): ResultadoUnion | undefined {
  if (tareas.length < 2) return undefined;
  const ordenadas = [...tareas].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  const principal = ordenadas[0]!;
  const absorbidas = ordenadas.slice(1);

  const pasos: NuevoItemChecklist[] = [
    ...(principal.checklist ?? []),
    ...absorbidas.flatMap((t) => [{ texto: t.titulo, hecho: t.estado === 'hecha' }, ...(t.checklist ?? [])]),
  ];
  const notas = ordenadas.map((t) => t.notas?.trim()).filter((n): n is string => !!n);
  const deadlines = ordenadas.map((t) => t.deadline).filter((d): d is string => !!d);
  const deadline = deadlines.length > 0 ? deadlines.reduce((a, b) => (a < b ? a : b)) : undefined;
  const prioridad = ordenadas.reduce<Prioridad>(
    (mejor, t) => (PESO_PRIORIDAD[t.prioridad] > PESO_PRIORIDAD[mejor] ? t.prioridad : mejor),
    principal.prioridad,
  );
  const proyectoId = principal.proyectoId ?? absorbidas.find((t) => t.proyectoId)?.proyectoId;

  const cambios: CambiosTarea = {
    checklist: pasos,
    ...(notas.length > 0 && { notas: notas.join('\n\n') }),
    ...(deadline && deadline !== principal.deadline && { deadline }),
    ...(prioridad !== principal.prioridad && { prioridad }),
    ...(proyectoId && proyectoId !== principal.proyectoId && { proyectoId }),
  };
  const revertir: CambiosTarea = {
    checklist: principal.checklist ?? null,
    notas: principal.notas ?? null,
    deadline: principal.deadline ?? null,
    prioridad: principal.prioridad,
    proyectoId: principal.proyectoId ?? null,
  };
  return { principal, absorbidas, cambios, revertir };
}
