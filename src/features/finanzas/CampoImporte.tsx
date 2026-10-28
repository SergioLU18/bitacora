import { useId } from 'react';
import { MONEDAS, parsearMonto } from '../../domain/finanzas';
import { useI18n } from '../../i18n/I18nProvider';
import { Campo, Input, Select } from '../../ui/Campos';

interface Props {
  etiqueta: string;
  /** Monto tal como se escribe ("1,500.50"). */
  texto: string;
  alCambiarTexto: (texto: string) => void;
  moneda: string;
  alCambiarMoneda: (moneda: string) => void;
  /** Muestra el error si el texto no es un monto válido (p. ej. tras intentar guardar). */
  validar: boolean;
  autoFocus?: boolean;
}

/** Monto + moneda en una fila. El monto se escribe libre y se interpreta con `parsearMonto`. */
export function CampoImporte({ etiqueta, texto, alCambiarTexto, moneda, alCambiarMoneda, validar, autoFocus }: Props) {
  const { t } = useI18n();
  const idMonto = useId();
  const idError = useId();
  const invalido = validar && parsearMonto(texto) === undefined;
  // Una moneda guardada que no está en la lista (p. ej. capturada en otra versión) sigue disponible.
  const monedas = MONEDAS.includes(moneda as (typeof MONEDAS)[number]) ? MONEDAS : [moneda, ...MONEDAS];

  return (
    <Campo etiqueta={etiqueta} htmlFor={idMonto} ayuda={invalido ? <span id={idError} className="text-peligro">{t.finanzas.montoInvalido}</span> : undefined}>
      <div className="flex gap-2">
        <Input
          id={idMonto}
          {...(autoFocus && { 'data-autofocus': true })}
          value={texto}
          onChange={(e) => alCambiarTexto(e.target.value)}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          enterKeyHint="done"
          aria-invalid={invalido}
          aria-describedby={invalido ? idError : undefined}
          className="flex-1 tabular-nums"
        />
        <Select value={moneda} onChange={(e) => alCambiarMoneda(e.target.value)} aria-label={t.finanzas.moneda} className="w-28">
          {monedas.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </Select>
      </div>
    </Campo>
  );
}
