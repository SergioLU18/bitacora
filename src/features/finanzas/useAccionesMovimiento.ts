import { useMemo } from 'react';
import { useRepositorios } from '../../data/RepositoryContext';
import type { Movimiento } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { useToast } from '../../ui/Toast';

/** Acciones sobre cobros y gastos, con toast de "Deshacer" y manejo de errores. */
export function useAccionesMovimiento() {
  const { movimientos } = useRepositorios();
  const { mostrar } = useToast();
  const { t } = useI18n();

  return useMemo(() => {
    const conError = async (operacion: Promise<unknown>) => {
      try {
        await operacion;
        return true;
      } catch (error) {
        console.error(error);
        mostrar({ mensaje: t.errores.generico, tono: 'error' });
        return false;
      }
    };

    return {
      async marcarPagado(movimiento: Movimiento) {
        if (await conError(movimientos.actualizar(movimiento.id, { pagado: true }))) {
          mostrar({
            mensaje: t.finanzas.marcadoPagado[movimiento.tipo],
            acciones: [
              { texto: t.acciones.deshacer, alHacer: () => void conError(movimientos.actualizar(movimiento.id, { pagado: false })) },
            ],
          });
        }
      },
      async eliminar(movimiento: Movimiento) {
        if (await conError(movimientos.eliminar(movimiento.id))) {
          mostrar({
            mensaje: t.finanzas.eliminado,
            acciones: [{ texto: t.acciones.deshacer, alHacer: () => void conError(movimientos.restaurar(movimiento.id)) }],
          });
        }
      },
      conError,
    };
  }, [movimientos, mostrar, t]);
}
