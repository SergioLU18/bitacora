import { beforeEach, describe, expect, it } from 'vitest';
import { ErrorValidacion } from '../../../domain/errores';
import { moverFecha } from '../../../domain/recorrido';
import { crearRepositorios } from '../index';
import type { Repositorios } from '../types';

let repos: Repositorios;
let reloj: Date;
let numeroDB = 0;

/** Fin del día local, como guarda la app las fechas "todo el día". */
const dia = (mes: number, d: number) => new Date(2026, mes - 1, d, 23, 59).toISOString();

beforeEach(() => {
  reloj = new Date(2026, 10, 30, 10, 0);
  repos = crearRepositorios({ nombreDB: `bitacora-recorrido-${++numeroDB}`, ahora: () => reloj });
});

async function proyectoConTareas() {
  const p = await repos.proyectos.crear({ nombre: 'Raya', entregaEstimada: dia(12, 24) });
  const crear = (titulo: string, deadline: string, extra = {}) =>
    repos.tareas.crear({ titulo, deadline, proyectoId: p.id, ...extra });
  const t1 = await crear('Uno', dia(12, 4));
  const t2 = await crear('Dos', dia(12, 11));
  const t2b = await crear('Dos bis', new Date(2026, 11, 11, 9, 30).toISOString());
  const t3 = await crear('Tres', dia(12, 18), { cancha: 'cliente', seguimiento: new Date(2026, 11, 16).toISOString() });
  const hecha = await crear('Hecha', dia(12, 20), { estado: 'hecha' });
  const otra = await repos.tareas.crear({ titulo: 'Otro proyecto', deadline: dia(12, 18) });
  return { p, t1, t2, t2b, t3, hecha, otra };
}

describe('recorrerFechas', () => {
  it('atrasar desde la primera mueve todas las pendientes y la entrega', async () => {
    const { p, t1, t2, t3, hecha, otra } = await proyectoConTareas();
    const plan = await repos.proyectos.recorrerFechas(p.id, { desde: t1.deadline!, dias: 7, moverEntrega: true, motivo: ' STP ' });

    expect(plan.tareas.map((x) => x.tarea.titulo)).toEqual(['Uno', 'Dos bis', 'Dos', 'Tres']);
    expect((await repos.tareas.obtener(t1.id))!.deadline).toBe(dia(12, 11));
    expect((await repos.tareas.obtener(t2.id))!.deadline).toBe(dia(12, 18));
    const tres = (await repos.tareas.obtener(t3.id))!;
    expect(tres.deadline).toBe(dia(12, 25));
    expect(tres.seguimiento).toBe(new Date(2026, 11, 23).toISOString());
    expect((await repos.tareas.obtener(hecha.id))!.deadline).toBe(dia(12, 20));
    expect((await repos.tareas.obtener(otra.id))!.deadline).toBe(dia(12, 18));

    const proyecto = (await repos.proyectos.obtener(p.id))!;
    expect(proyecto.entregaEstimada).toBe(dia(12, 31));
    expect(proyecto.entregaEstimadaInicial).toBe(dia(12, 24));

    const eventos = await repos.historial.listar({ proyectoId: p.id });
    expect(eventos.find((e) => e.detalle.tipo === 'fechas_recorridas')?.detalle).toEqual({
      tipo: 'fechas_recorridas',
      dias: 7,
      desde: dia(12, 4),
      tareas: 4,
      entrega: { de: dia(12, 24), a: dia(12, 31) },
      motivo: 'STP',
    });
    // Un solo evento: no uno por tarea.
    expect(eventos.filter((e) => e.detalle.tipo === 'deadline_tarea')).toHaveLength(0);
  });

  it('atrasar desde una tarea intermedia solo mueve de ahí en adelante (el mismo día incluido)', async () => {
    const { p, t1, t2, t2b } = await proyectoConTareas();
    const plan = await repos.proyectos.recorrerFechas(p.id, { desde: t2.deadline!, dias: 3, moverEntrega: false });

    expect(plan.tareas).toHaveLength(3);
    expect((await repos.tareas.obtener(t1.id))!.deadline).toBe(dia(12, 4));
    expect((await repos.tareas.obtener(t2.id))!.deadline).toBe(dia(12, 14));
    // Conserva la hora.
    expect((await repos.tareas.obtener(t2b.id))!.deadline).toBe(new Date(2026, 11, 14, 9, 30).toISOString());
    expect((await repos.proyectos.obtener(p.id))!.entregaEstimada).toBe(dia(12, 24));
  });

  it('excluye las tareas indicadas', async () => {
    const { p, t2, t2b } = await proyectoConTareas();
    const plan = await repos.proyectos.recorrerFechas(p.id, { desde: t2.deadline!, dias: 1, moverEntrega: false, excluir: [t2.id] });
    expect(plan.tareas.map((x) => x.tarea.id)).not.toContain(t2.id);
    expect((await repos.tareas.obtener(t2.id))!.deadline).toBe(dia(12, 11));
    expect((await repos.tareas.obtener(t2b.id))!.deadline).toBe(new Date(2026, 11, 12, 9, 30).toISOString());
  });

  it('"Deshacer" recorre de vuelta y anula el evento', async () => {
    const { p, t1, t2 } = await proyectoConTareas();
    await repos.proyectos.recorrerFechas(p.id, { desde: t1.deadline!, dias: 7, moverEntrega: true });
    await repos.proyectos.recorrerFechas(p.id, { desde: moverFecha(t1.deadline!, 7), dias: -7, moverEntrega: true });

    expect((await repos.tareas.obtener(t1.id))!.deadline).toBe(dia(12, 4));
    expect((await repos.tareas.obtener(t2.id))!.deadline).toBe(dia(12, 11));
    expect((await repos.proyectos.obtener(p.id))!.entregaEstimada).toBe(dia(12, 24));
    const eventos = await repos.historial.listar({ proyectoId: p.id });
    expect(eventos.some((e) => e.detalle.tipo === 'fechas_recorridas')).toBe(false);
  });

  it('valida los días', async () => {
    const { p, t1 } = await proyectoConTareas();
    await expect(repos.proyectos.recorrerFechas(p.id, { desde: t1.deadline!, dias: 0, moverEntrega: true })).rejects.toBeInstanceOf(
      ErrorValidacion,
    );
    await expect(repos.proyectos.recorrerFechas(p.id, { desde: t1.deadline!, dias: 1.5, moverEntrega: true })).rejects.toBeInstanceOf(
      ErrorValidacion,
    );
  });
});
