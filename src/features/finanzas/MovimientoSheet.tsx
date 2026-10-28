import { parseISO } from 'date-fns';
import { Trash } from 'lucide-react';
import { useCallback, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useProyectos } from '../../data/hooks';
import { usePreferencia } from '../../data/hooks/usePreferencia';
import { useRepositorios } from '../../data/RepositoryContext';
import { MONEDA_POR_DEFECTO, montoEditable, parsearMonto } from '../../domain/finanzas';
import { TIPOS_MOVIMIENTO, type Movimiento, type TipoMovimiento } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { inicioDelDia, valorDia } from '../../lib/fechas';
import { separadorDecimal } from '../../lib/numeros';
import { Button } from '../../ui/Button';
import { Campo, Input, Segmentado, Select } from '../../ui/Campos';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';
import { CampoImporte } from './CampoImporte';
import { useAccionesMovimiento } from './useAccionesMovimiento';

/** Moneda del último movimiento capturado: la siguiente vez se propone la misma. */
export function useMonedaPreferida(): [string, (moneda: string) => void] {
  return usePreferencia<string>('monedaFinanzas', MONEDA_POR_DEFECTO);
}

interface OpcionesEditor {
  /** Proyecto fijo (pestaña Finanzas de un proyecto). Sin él, el formulario pide elegirlo. */
  proyectoId?: string;
  /** Moneda propuesta para movimientos nuevos (p. ej. la del monto acordado). */
  moneda?: string;
}

/** Estado del editor de movimientos: `abrir('gasto')` crea, `abrir(movimiento)` edita. */
export function useEditorMovimiento({ proyectoId, moneda }: OpcionesEditor = {}): {
  abrir: (destino?: TipoMovimiento | Movimiento) => void;
  editor: ReactNode;
} {
  const [monedaPreferida, setMonedaPreferida] = useMonedaPreferida();
  const [estado, setEstado] = useState<{ abierto: boolean; original?: Movimiento; tipo: TipoMovimiento; apertura: number }>({
    abierto: false,
    tipo: 'cobro',
    apertura: 0,
  });
  const abrir = useCallback(
    (destino?: TipoMovimiento | Movimiento) =>
      setEstado((e) => ({
        abierto: true,
        apertura: e.apertura + 1,
        ...(typeof destino === 'object' ? { original: destino, tipo: destino.tipo } : { tipo: destino ?? 'cobro' }),
      })),
    [],
  );
  const editor = (
    <MovimientoSheet
      key={`movimiento-${estado.apertura}`}
      abierto={estado.abierto}
      proyectoId={proyectoId}
      original={estado.original}
      tipoInicial={estado.tipo}
      monedaInicial={moneda ?? monedaPreferida}
      alCrear={(m) => m.moneda !== monedaPreferida && setMonedaPreferida(m.moneda)}
      alCerrar={() => setEstado((e) => ({ ...e, abierto: false }))}
    />
  );
  return { abrir, editor };
}

interface Props {
  abierto: boolean;
  proyectoId?: string;
  /** Sin movimiento: se crea uno nuevo. */
  original?: Movimiento;
  tipoInicial: TipoMovimiento;
  monedaInicial: string;
  alCrear: (movimiento: Movimiento) => void;
  alCerrar: () => void;
}

function MovimientoSheet({ abierto, proyectoId, original, tipoInicial, monedaInicial, alCrear, alCerrar }: Props) {
  const { t, locale } = useI18n();
  const { movimientos } = useRepositorios();
  const proyectos = useProyectos();
  const { mostrar } = useToast();
  const acciones = useAccionesMovimiento();
  const idForm = useId();
  const idConcepto = useId();
  const idFecha = useId();
  const idProyecto = useId();

  const [tipo, setTipo] = useState<TipoMovimiento>(original?.tipo ?? tipoInicial);
  const [concepto, setConcepto] = useState(original?.concepto ?? '');
  const [monto, setMonto] = useState(original ? montoEditable(original.monto, separadorDecimal(locale)) : '');
  const [moneda, setMoneda] = useState(original?.moneda ?? monedaInicial);
  const fechaOriginal = original ? valorDia(parseISO(original.fecha)) : undefined;
  const [fecha, setFecha] = useState(fechaOriginal ?? valorDia(new Date()));
  const [proyecto, setProyecto] = useState(original?.proyectoId ?? proyectoId ?? '');
  const [pagado, setPagado] = useState(original?.pagado ?? true);
  const [intentado, setIntentado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  // Los archivados no se ofrecen, salvo el del movimiento que se edita.
  const opcionesProyecto = (proyectos.datos ?? []).filter((p) => p.estado !== 'archivado' || p.id === proyecto);
  const proyectoElegido = proyecto || opcionesProyecto[0]?.id || '';
  const pedirProyecto = !proyectoId;
  const puedeGuardar = !!concepto.trim() && !!monto.trim() && !!fecha && !!proyectoElegido && !guardando;

  const guardar = async (e?: FormEvent) => {
    e?.preventDefault();
    setIntentado(true);
    const centavos = parsearMonto(monto);
    const dia = inicioDelDia(fecha);
    if (!puedeGuardar || centavos === undefined || !dia) return;
    setGuardando(true);
    const datos = { proyectoId: proyectoElegido, tipo, concepto, monto: centavos, moneda, pagado };
    let creado: Movimiento | undefined;
    const ok = await acciones.conError(
      original
        ? movimientos.actualizar(original.id, { ...datos, ...(fecha !== fechaOriginal && { fecha: dia }) })
        : movimientos.crear({ ...datos, fecha: dia }).then((m) => (creado = m)),
    );
    setGuardando(false);
    if (ok) {
      if (creado) alCrear(creado);
      mostrar({ mensaje: original ? t.finanzas.guardado : t.finanzas.creado[tipo] });
      alCerrar();
    }
  };

  return (
    <Sheet
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={original ? t.finanzas.editar : t.finanzas.registrar[tipo]}
      pie={
        <>
          {original && (
            <Button
              variante="peligro"
              icono={<Trash className="size-4" />}
              onClick={() => {
                void acciones.eliminar(original);
                alCerrar();
              }}
              className="-ml-2"
            >
              {t.acciones.eliminar}
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button onClick={alCerrar} className="max-sm:hidden">
              {t.acciones.cancelar}
            </Button>
            <Button type="submit" form={idForm} variante="primario" disabled={!puedeGuardar}>
              {original ? t.acciones.guardar : t.acciones.crear}
            </Button>
          </div>
        </>
      }
    >
      <form
        id={idForm}
        onSubmit={guardar}
        onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && void guardar()}
        className="flex flex-col gap-5"
      >
        <Segmentado
          etiqueta={t.finanzas.tipoCampo}
          opciones={TIPOS_MOVIMIENTO}
          valor={tipo}
          alCambiar={setTipo}
          render={(x) => t.finanzas.tipo[x]}
        />
        <Campo etiqueta={t.finanzas.concepto} htmlFor={idConcepto}>
          <Input
            id={idConcepto}
            data-autofocus
            value={concepto}
            onChange={(e) => setConcepto(e.target.value)}
            placeholder={t.finanzas.conceptoPlaceholder[tipo]}
            enterKeyHint="next"
          />
        </Campo>
        <CampoImporte
          etiqueta={t.finanzas.monto}
          texto={monto}
          alCambiarTexto={setMonto}
          moneda={moneda}
          alCambiarMoneda={setMoneda}
          validar={intentado}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta={t.finanzas.fecha} htmlFor={idFecha}>
            <Input id={idFecha} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
          </Campo>
          {pedirProyecto && (
            <Campo etiqueta={t.campos.proyecto} htmlFor={idProyecto}>
              <Select id={idProyecto} value={proyectoElegido} onChange={(e) => setProyecto(e.target.value)}>
                {opcionesProyecto.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </Select>
            </Campo>
          )}
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-[15px] text-texto-2 md:text-sm">
          <input
            type="checkbox"
            checked={pagado}
            onChange={(e) => setPagado(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--acento)]"
          />
          <span>
            <span className="block font-medium text-texto">{t.finanzas.pagado[tipo]}</span>
            <span className="mt-0.5 block text-[13px]">{t.finanzas.pagadoAyuda[tipo]}</span>
          </span>
        </label>
      </form>
    </Sheet>
  );
}
