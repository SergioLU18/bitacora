import { useI18n } from '../../i18n/I18nProvider';
import { FormularioEntrar } from './SeccionCuenta';

/** Pantalla completa de acceso: la app no se usa sin sesión cuando hay Supabase configurado. */
export function PantallaAcceso() {
  const { t } = useI18n();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-safe pt-[calc(env(safe-area-inset-top)+2rem)] pb-[calc(env(safe-area-inset-bottom)+2rem+var(--teclado))]">
      <div className="w-full max-w-sm animate-entrada">
        <div className="mb-8 flex flex-col items-center text-center">
          <img src="/logo.svg" alt="" className="mb-4 size-14 rounded-[23%] shadow-elevada" />
          <h1 className="text-[28px] leading-tight font-bold tracking-tight">{t.app.nombre}</h1>
          <p className="mt-1 text-[15px] text-texto-2">{t.cuenta.accesoTexto}</p>
        </div>
        <div className="rounded-2xl bg-superficie shadow-elevada">
          <FormularioEntrar />
        </div>
      </div>
    </main>
  );
}
