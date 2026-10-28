import { Trash } from 'lucide-react';
import { useCallback, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useRepositorios } from '../../data/RepositoryContext';
import { montoEditable, parsearMonto } from '../../domain/finanzas';
import type { Proyecto } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { separadorDecimal } from '../../lib/numeros';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';
import { CampoImporte } from './CampoImporte';
import { useMonedaPreferida } from './MovimientoSheet';

/** Editor del monto acordado de un proyecto. */
export function useEditorAcordado(proyecto: Proyecto): { abrir: () => void; hoja: ReactNode } {
  const [monedaPreferida] = useMonedaPreferida();
  const [estado, setEstado] = useState({ abierto: false, apertura: 0 });
  const abrir = useCallback(() => setEstado((e) => ({ abierto: true, apertura: e.apertura + 1 })), []);
  const hoja = (
    <AcordadoSheet
      key={`acordado-${estado.apertura}`}
      abierto={estado.abierto}
      proyecto={proyecto}
      monedaInicial={monedaPreferida}
      alCerrar={() => setEstado((e) => ({ ...e, abierto: false }))}
    />
  );
  return { abrir, hoja };
}

interface Props {
  abierto: boolean;
  proyecto: Proyecto;
  monedaInicial: string;
  alCerrar: () => void;
}

function AcordadoSheet({ abierto, proyecto, monedaInicial, alCerrar }: Props) {
  const { t, locale } = useI18n();
  const { proyectos } = useRepositorios();
  const { mostrar } = useToast();
  const idForm = useId();
  const actual = proyecto.presupuesto;
  const [monto, setMonto] = useState(actual ? montoEditable(actual.monto, separadorDecimal(locale)) : '');
  const [moneda, setMoneda] = useState(actual?.moneda ?? monedaInicial);
  const [intentado, setIntentado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const cambiar = async (presupuesto: Proyecto['presupuesto'] | null, mensaje: string) => {
    setGuardando(true);
    try {
      await proyectos.actualizar(proyecto.id, { presupuesto });
      mostrar({
        mensaje,
        acciones: [{ texto: t.acciones.deshacer, alHacer: () => void proyectos.actualizar(proyecto.id, { presupuesto: actual ?? null }) }],
      });
      alCerrar();
    } catch (error) {
      console.error(error);
      mostrar({ mensaje: t.errores.generico, tono: 'error' });
    } finally {
      setGuardando(false);
    }
  };

  const guardar = async (e?: FormEvent) => {
    e?.preventDefault();
    setIntentado(true);
    const centavos = parsearMonto(monto);
    if (centavos === undefined || guardando) return;
    await cambiar({ monto: centavos, moneda }, t.finanzas.acordadoGuardado);
  };

  return (
    <Sheet
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={t.finanzas.acordado}
      pie={
        <>
          {actual && (
            <Button
              variante="peligro"
              icono={<Trash className="size-4" />}
              onClick={() => void cambiar(null, t.finanzas.acordadoQuitado)}
              disabled={guardando}
              className="-ml-2"
            >
              {t.finanzas.quitar}
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button onClick={alCerrar} className="max-sm:hidden">
              {t.acciones.cancelar}
            </Button>
            <Button type="submit" form={idForm} variante="primario" disabled={!monto.trim() || guardando}>
              {t.acciones.guardar}
            </Button>
          </div>
        </>
      }
    >
      <form id={idForm} onSubmit={guardar} className="flex flex-col gap-3">
        <p className="text-[15px] text-texto-2 md:text-sm">{t.finanzas.acordadoAyuda}</p>
        <CampoImporte
          etiqueta={t.finanzas.monto}
          texto={monto}
          alCambiarTexto={setMonto}
          moneda={moneda}
          alCambiarMoneda={setMoneda}
          validar={intentado}
          autoFocus
        />
      </form>
    </Sheet>
  );
}
