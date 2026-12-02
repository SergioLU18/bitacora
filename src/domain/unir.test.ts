import { describe, expect, it } from 'vitest';
import type { Tarea } from './types';
import { unirTareas } from './unir';

let contador = 0;
function tarea(datos: Partial<Tarea> = {}): Tarea {
  contador++;
  return {
    id: `t${contador}`,
    titulo: `Tarea ${contador}`,
    prioridad: 'media',
    estado: 'pendiente',
    cancha: 'mia',
    createdAt: new Date(2026, 10, 8, 11, contador).toISOString(),
    updatedAt: new Date(2026, 10, 8, 11, contador).toISOString(),
    ...datos,
  };
}

describe('unirTareas', () => {
  it('necesita al menos dos tareas', () => {
    expect(unirTareas([])).toBeUndefined();
    expect(unirTareas([tarea()])).toBeUndefined();
  });

  it('la más antigua queda como tarea y las demás son pasos, en orden de captura', () => {
    const b = tarea({ titulo: 'Solo lectura' });
    const a = tarea({ titulo: 'Usuario para el cliente', createdAt: new Date(2026, 10, 8, 10, 0).toISOString() });
    const c = tarea({ titulo: 'Un usuario, varias oficinas', estado: 'hecha' });
    const union = unirTareas([b, c, a])!;
    expect(union.principal).toBe(a);
    expect(union.absorbidas.map((t) => t.id)).toEqual([b.id, c.id]);
    expect(union.cambios.checklist).toEqual([
      { texto: 'Solo lectura', hecho: false },
      { texto: 'Un usuario, varias oficinas', hecho: true },
    ]);
  });

  it('conserva los pasos existentes y aplana los de las absorbidas', () => {
    const a = tarea({ checklist: [{ id: 'p1', texto: 'Paso previo', hecho: true }] });
    const b = tarea({ titulo: 'Con pasos', checklist: [{ id: 'p2', texto: 'Sub paso', hecho: false }] });
    const union = unirTareas([a, b])!;
    expect(union.cambios.checklist).toEqual([
      { id: 'p1', texto: 'Paso previo', hecho: true },
      { texto: 'Con pasos', hecho: false },
      { id: 'p2', texto: 'Sub paso', hecho: false },
    ]);
  });

  it('se queda con la fecha más próxima, la prioridad más alta y el proyecto disponible', () => {
    const a = tarea({ deadline: new Date(2026, 10, 20).toISOString(), notas: 'Nota A' });
    const b = tarea({ deadline: new Date(2026, 10, 15).toISOString(), prioridad: 'alta', proyectoId: 'py', notas: 'Nota B' });
    const union = unirTareas([a, b])!;
    expect(union.cambios).toMatchObject({
      deadline: b.deadline,
      prioridad: 'alta',
      proyectoId: 'py',
      notas: 'Nota A\n\nNota B',
    });
  });

  it('no toca lo que ya tenía la principal si no mejora', () => {
    const a = tarea({ deadline: new Date(2026, 10, 10).toISOString(), prioridad: 'alta', proyectoId: 'p1' });
    const b = tarea({ deadline: new Date(2026, 10, 15).toISOString(), prioridad: 'baja', proyectoId: 'p2' });
    const { cambios } = unirTareas([a, b])!;
    expect(cambios.deadline).toBeUndefined();
    expect(cambios.prioridad).toBeUndefined();
    expect(cambios.proyectoId).toBeUndefined();
    expect(cambios.notas).toBeUndefined();
  });

  it('"revertir" devuelve la principal a su estado original', () => {
    const a = tarea({ notas: 'Original' });
    const b = tarea({ deadline: new Date(2026, 10, 15).toISOString(), prioridad: 'alta', proyectoId: 'py' });
    const { revertir } = unirTareas([a, b])!;
    expect(revertir).toEqual({ checklist: null, notas: 'Original', deadline: null, prioridad: 'media', proyectoId: null });
  });
});
