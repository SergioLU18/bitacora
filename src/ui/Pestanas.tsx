import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

/**
 * Pestañas subrayadas para alternar secciones de una vista (p. ej. Tareas / Notas).
 * Si no caben (móvil), se desplazan horizontalmente.
 */
export function Pestanas<T extends string>({
  opciones,
  valor,
  alCambiar,
  etiqueta,
  render,
  className,
}: {
  opciones: readonly T[];
  valor: T;
  alCambiar: (valor: T) => void;
  etiqueta: string;
  render: (opcion: T) => ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('-mx-4 overflow-x-auto px-4 scrollbar-oculta md:mx-0 md:px-0', className)}>
      <div role="tablist" aria-label={etiqueta} className="flex w-max min-w-full gap-6 border-b border-borde">
      {opciones.map((opcion) => {
        const activa = opcion === valor;
        return (
          <button
            key={opcion}
            type="button"
            role="tab"
            aria-selected={activa}
            onClick={() => alCambiar(opcion)}
            className={cn(
              '-mb-px flex h-11 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 text-[15px] font-medium whitespace-nowrap transition-colors md:h-10 md:text-sm',
              activa ? 'border-acento text-texto' : 'border-transparent text-texto-2 hover:text-texto',
            )}
          >
            {render(opcion)}
          </button>
        );
      })}
      </div>
    </div>
  );
}
